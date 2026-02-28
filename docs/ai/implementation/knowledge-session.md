# Knowledge: Session (Module)

## Overview

**Entry point:** Session feature — HTTP API `/api/sessions` and all session lifecycle operations (entry, plate attach, bill, payment, exit).  
**Purpose:** Implements parking session management: create session (member or guest via RFID or explicit guest entry), attach license plate/ANPR, calculate and pay bill, complete or override exit. Resolves user from RFID (GuestCard or member `rfid_cards`), enforces one ongoing session per user per lot, and keeps lot `ongoing_count` in sync.  
**Language:** Node.js (CommonJS), Express.  
**High-level behavior:** Client calls `POST/GET/PUT/DELETE /api/sessions` and sub-routes; requests pass through rate limiter and `authenticate` → **SessionRoutes** → **SessionController**. Controller uses **SessionService** for user resolution and bill computation, and **Session**, **User**, **Lot**, **GuestCard**, **GuestPayment** models. Success responses use `{ message, data? }`; list endpoints add `pagination`. For full handler list and route table, see [Knowledge: Session Controller](knowledge-session-controller.md).

---

## Implementation Details

### Layer summary

| Layer | File | Responsibility |
|-------|------|----------------|
| **Routes** | `backend/routes/SessionRoutes.js` | Mounts handlers; `GET /`, `GET /lookup-by-plate`, `GET /lookup-by-rfid`, `GET /stale-unpaid`, `POST /entry`, `POST /guest-entry` (before `:session_id`); then `/:session_id`, etc. RBAC: `entry` and `guest-entry` → `requireRole(['admin','kiosk'])`, `exit-override` → `requireAdmin`. |
| **Controller** | `backend/controllers/SessionController.js` | Request validation, lot/user existence checks, capacity and duplicate-session checks, call SessionService for `resolveUserFromRfid`, `isMembershipActive`, `computeGuestBill`, `resolveGuestRate`; atomically update lot `ongoing_count`; optional MongoDB transaction for complete/exit/override. |
| **Service** | `backend/services/SessionService.js` | `resolveUserFromRfid(rfid, options)`, `isMembershipActive(user)`, `resolveGuestRate(currency)`, `computeGuestBill(session, options)`; throws `ApiError` for 400/404/500. |
| **Model** | `backend/models/Session.js` | Schema: session_id, RFID, user_id, lot_id, status (ongoing|complete), start_time, end_time, bill (currency, amount, status, calculated_at, receipt, rate_per_hour_used, amount_source), membership_covered_at_entry, payment_idempotency_keys, events, anpr, media, review. Pre-save: generate session_id, validate end_time > start_time, receipt only when paid. Partial unique index `{ user_id, lot_id, RFID, status }` for status = 'ongoing' (supports “one ongoing session per card+lot” for guests and per user+lot for members). |

### Core execution flows

- **Entry:** **Unified entry** `POST /api/sessions/entry` (body: `RFID`, `lot_id`, **`gate_id`** required; optional `device_id`): server resolves user from RFID (GuestCard → default guest; User.rfid_cards → member) and creates session; no `user_id` or `entry_mode` in body — one endpoint for the booth. **Guest entry** `POST /api/sessions/guest-entry`: body `RFID`, `lot_id`, **`gate_id`** required; `user_id` is **optional** — if omitted, guest user is resolved from RFID (RFID must be a guest card). **Member session** `POST /api/sessions`: body `lot_id`, `RFID`, **`gate_id`** required, optional `user_id`, `entry_mode`. In all cases: validate lot and **gate exists in lot**; if gate has a paired **gate_controller** Device and MQTT is unavailable → **503** `GATE_CONTROL_UNAVAILABLE` (avoids "scanned but gate won't open"); else validate, SessionService.resolveUserFromRfid where applicable, check no existing ongoing session (guest: card+lot; member: user+lot), incrementLotOngoingCountIfUnderCapacity → new Session → publish `open_gate` to MQTT `parking/gates/{gate_id}/control` → 201 + session + user + lot. Lots without automatic gates proceed normally.
- **Exit (stepwise):** `calculateExitBill` → SessionService.computeGuestBill → set session.bill (unpaid); `processPayment` → idempotency check → set bill paid + receipt; `completeSession` → end_time, status complete, decrement lot (inside optional transaction).
- **Exit (atomic):** `exitFlow` → compute bill (or reuse), set bill/paid if needed, end_time, status complete, decrement lot (optional transaction).
- **Lookup:** `lookupByPlate` (ongoing by license_plate/anpr.plate); `lookupByRfid` (resolveUserFromRfid → ongoing sessions for user, optional lot_id filter).

### Key patterns

- **Stable IDs:** session_id, user_id, lot_id (string fields) for API and cross-collection references.
- **Optional transaction:** `runWithOptionalTransaction(callback)` in controller: replica set → Mongo transaction; standalone → callback without session so dev works without replica set.
- **Capacity:** Lot.ongoing_count incremented only when under capacity (`$expr` in findOneAndUpdate); decremented on complete/exitOverride/exitFlow.
- **Membership:** `membership_covered_at_entry` set at entry; exit uses it plus optional `MAX_MEMBERSHIP_COVERED_HOURS` cap; membership path → amount 0.
- **Guest rate:** body amount → body/env rate_per_hour → GuestPayment rate card (is_rate_card, currency) by created_at.
- **Calculate-bill precedence:** When both `amount` and `rate_per_hour` are sent to `POST .../calculate-bill`, behaviour is controlled by env **`BILL_PREFER_FIXED_WHEN_BOTH`** (default `true`): `true` → use fixed amount (`amount_source: 'fixed'`); `false` → use rate_per_hour. See `SessionService.computeGuestBill` and `backend/.env.example`.

### Session completion mode (operator vs kiosk)

Who the driver interacts with at exit is configured by the env var **`SESSION_COMPLETION_MODE`** (allowed values: `operator` | `kiosk`). It is read at startup by `lib/sessionCompletionMode.js`; invalid or missing → default `operator` with a startup warning. This does not change backend session logic; it dictates **which endpoints clients are expected to use** to complete sessions.

| Mode | Who at exit | Endpoints used to complete sessions |
|------|-------------|-------------------------------------|
| **operator** | Human operator | Operator UI explicitly calls **POST .../complete** (after payment), **POST .../exit** (atomic), or **POST .../exit-override** (admin only). Stepwise: calculate-bill → payment → complete; or single **exit** for atomic. |
| **kiosk** | Exit kiosk | Kiosk uses **POST .../exit** (exitFlow) as the primary path: one call to compute bill, record payment (or membership), and set session complete. **exit-override** only for admin/maintenance. |

- **Operator mode:** Guest flow = lookup-by-rfid → calculate-bill → payment → complete (or exit); member flow = lookup-by-rfid → exit or complete. Override = exit-override (admin).
- **Kiosk mode:** Guest and member flows = lookup-by-rfid → **exit** (atomic). No separate complete step; exitFlow does bill + payment + complete in one go.
- The mode can be read by frontends via build-time env or **GET /api/config** (returns `{ session_completion_mode }`; requires JWT auth). See feature docs `docs/ai/requirements/feature-session-completion-mode.md` and `docs/ai/design/feature-session-completion-mode.md`.

---

## IRL flows: operator/driver actions and system behavior

Below are the real-world flows you described, with **system behavior** (what the session API and backend do) after each interaction.

### Guest flow (no membership)

| # | Operator / driver action | System behavior |
|---|---------------------------|-----------------|
| 1 | Driver arrives at entry gate and says they don’t have a membership. | — |
| 2 | Operator scans the **guest card**. | — |
| 3 | Operator hands that **scanned guest card** to the driver. | — |
| 4 | Operator creates a **guest session** for this driver (e.g. from booth/kiosk). | **POST /api/sessions/entry** (recommended) or **POST /api/sessions/guest-entry** (admin/kiosk only). Body: `RFID` (guest card id), `lot_id`, **`gate_id`** (required), optional `device_id`. `user_id` is **not** required: if omitted, system resolves guest user from RFID (must be a GuestCard). System: validates lot and gate; if gate has automatic controller and MQTT unavailable → 503; else resolves user, ensures no duplicate ongoing session for that card+lot, increments lot `ongoing_count`, creates Session, publishes gate-open to MQTT, event `entry`. Returns session + user + lot. |
| 5 | Driver drives in. | — |
| 6 | Driver finds a spot and parks. | (Optional) **POST /api/sessions/:session_id/attach-plate** if plate/ANPR is captured at gate; updates session with license_plate, anpr, media, review.needs_review. |
| 7 | Driver leaves and does their thing (~1h). | Session remains `ongoing`; `start_time` already set at entry. |
| 8 | Driver returns, drives to exit gate, hands operator the **guest card**. | — |
| 9 | Operator scans the card. | **GET /api/sessions/lookup-by-rfid?rfid=...&lot_id=...** (optional). System: resolves RFID to guest user, finds ongoing session(s) for that user (and lot). Returns 200 with `data: [session, ...]` or empty. Operator uses this to confirm identity and get the session to charge. |
| 10 | Operator confirms it’s the same driver, tells the amount to pay. | Operator (or UI) may call **GET /api/sessions/:session_id/estimate-bill** for live estimate; for final amount, **POST /api/sessions/:session_id/calculate-bill** (or use exit flow). System: computes guest bill (rate × hours or fixed amount), sets `session.bill` (amount, status `unpaid`, `calculated_at`), stores exit media if provided. Returns bill and `requires_payment`. |
| 11 | Driver pays. | **POST /api/sessions/:session_id/payment**. Body: `method` (e.g. cash, card, qr), optional `idempotency_key`. System: marks bill `paid`, records receipt, appends `payment_received` event. |
| 12 | Operator completes the exit. | **POST /api/sessions/:session_id/complete**. System: sets `end_time`, `status: complete`, event `completed`; decrements lot `ongoing_count` (in optional transaction). |
| 13 | Driver drives out of the lot. | — |

**Alternative:** Steps 10–12 can be done in one call: **POST /api/sessions/:session_id/exit** (exitFlow) with `rate_per_hour`/`amount`, `payment_method`, optional `idempotency_key` and `exit_media`. System calculates bill, applies payment, completes session, and decrements lot in one go.

---

### User flow (member, operator-assisted)

| # | Operator / driver action | System behavior |
|---|---------------------------|-----------------|
| 1 | Driver arrives at entry gate and hands the operator **their (member) card**. | — |
| 2 | Operator scans the card. | — |
| 3 | Operator hands the card back. | — |
| 4 | Operator creates a **member session** (or kiosk does it). | **POST /api/sessions**. Body: `RFID`, `lot_id`, **`gate_id`** (required), optional `device_id`. System: validates lot and gate (503 if gate has controller but MQTT unavailable); `resolveUserFromRfid(RFID)` → finds User by `rfid_cards`, checks membership active; no duplicate ongoing session for user+lot; increments lot `ongoing_count`; creates Session; publishes gate-open to MQTT. Event `entry`. Returns session + user + lot. |
| 5 | Driver drives in, finds a spot, parks, does their thing (~1h), then returns. | (Optional) attach-plate if needed. Session stays `ongoing`. |
| 6 | Driver drives to exit gate, hands operator the card. | — |
| 7 | Operator scans the card. | **GET /api/sessions/lookup-by-rfid?rfid=...&lot_id=...**. System: resolves RFID to member user, returns ongoing session(s). Operator confirms driver and session. |
| 8 | Operator hands card back; driver is allowed to leave (membership covers stay). | **POST /api/sessions/:session_id/exit** (or calculate-bill → payment → complete). System: `computeGuestBill` sees `membership_covered_at_entry` (and optional `MAX_MEMBERSHIP_COVERED_HOURS`); amount = 0, no payment required; sets `end_time`, `status: complete`, event `completed`, decrements lot `ongoing_count`. |
| 9 | Driver drives out of the lot. | — |

---

### User flow (member, kiosk self-service)

| # | Driver action | System behavior |
|---|----------------|-----------------|
| 1 | Driver arrives at entry gate and **scans their card at the entry kiosk**. | Kiosk (with kiosk/auth token) calls **POST /api/sessions** with `RFID`, `lot_id`, **`gate_id`** (required), optional `device_id`. Same as operator-assisted: validate lot and gate; resolveUserFromRfid (member); increment capacity; create Session; publish gate-open to MQTT; event `entry`. |
| 2 | Driver drives in, parks, does their thing (~1h), returns. | Session remains `ongoing`. |
| 3 | Driver drives to exit gate and **scans their card at the exit kiosk**. | Kiosk calls **GET /api/sessions/lookup-by-rfid?rfid=...&lot_id=...** to get ongoing session(s). Then **POST /api/sessions/:session_id/exit** (or stepwise calculate-bill → payment → complete). For member with coverage: amount 0, session completed, lot decremented. |
| 4 | Driver drives out of the lot. | — |

---

**Summary**

- **Guest:** Entry = **guest-entry** (RFID = guest card, explicit guest user). Exit = **lookup-by-rfid** → **calculate-bill** (or skip if using exit) → **payment** → **complete**, or single **exit**.
- **Member (operator or kiosk):** Entry = **POST /api/sessions** (RFID = member card; system resolves user and membership). Exit = **lookup-by-rfid** → **exit** (or stepwise); membership path → no payment, session completed, lot count decremented.
- **Optional:** **attach-plate** when plate/ANPR is captured; **estimate-bill** for live estimate before payment; **exit-override** (admin only) for lost card / dispute (complete without normal payment).

---

## Payment: what the project has and what it does not

### What the project has

- **Recording payment by method:** The session API accepts a **payment method** and records it on the session.
  - **POST /api/sessions/:session_id/payment** — body: `method` (required for non-membership), `payment_data` (optional JSON), `idempotency_key` (optional).
  - **Allowed methods (allowlist):** `card`, `cash`, `qr`, `nfc`, `visa`, `local_bank`.
  - **POST /api/sessions/:session_id/exit** (exitFlow) — body: `payment_method` (e.g. `cash`), same allowlist; default `cash` if omitted.
- **Stored on Session:** `bill.status` → `paid`; `bill.receipt` → `{ amount, method, transaction_id, createdAt }`. Optional `payment_data` from the client is echoed back in the response as `gateway_response` (not persisted on the receipt schema; check controller for exact storage).
- **Idempotency:** `idempotency_key` prevents double-recording the same payment when the client retries.
- **Kiosk role:** Kiosks (role `kiosk`) can call session APIs, including payment and exit. Kiosk model has `kiosk_type`: `entry`, `exit`, `payment`, `combined` — so a kiosk can be designated for payment/combined; the backend does not treat payment kiosks differently beyond RBAC (kiosk can call the same session payment/exit endpoints).

So **card, cash, and QR are supported in the sense** that the backend will accept and record `method: 'card'`, `method: 'cash'`, or `method: 'qr'` (and nfc, visa, local_bank). The **kiosk** (or operator UI) is expected to collect payment by the chosen method and then call the session payment API to record it.

### What the project does not have

- **No payment gateway integration:** There are no API calls to Stripe, Momo, VNPay, or any card/QR acquirer. The backend does **not**:
  - Initiate or confirm card transactions.
  - Generate QR codes or handle QR callbacks.
  - Validate that cash was received.
- **No hardware integration:** No driver for card readers, cash drawers, or QR scanners. The kiosk/operator is responsible for the real payment step; the backend only records the outcome (method + optional `payment_data`).
- **GuestPayment model** is used for **pricing** (guest rate cards: amount, currency, `is_rate_card`), not for processing payment transactions.

### Summary

| Question | Answer |
|----------|--------|
| Does the project have payment? | Yes: **recording** of payment (method + amount + idempotency). No: **no gateway or hardware** integration. |
| How is payment done? | Client (operator or kiosk) performs or confirms the real payment (cash/card/QR), then calls **POST .../payment** or **POST .../exit** with `method` (and optional `payment_data`). Backend marks the bill paid and stores the receipt. |
| Card / cash / QR on a kiosk? | **Supported as recorded methods:** the backend allowlists `card`, `cash`, `qr`, `nfc`, `visa`, `local_bank`. A kiosk can call the session payment/exit API with one of these after the kiosk (or attached device) has collected payment. Actual card/QR handling must be implemented in the kiosk app or an external service. |

---

## Dependencies

### Depth 1 (direct)

| Node | Type | Notes |
|------|------|--------|
| SessionRoutes | Internal | Express router; imports all SessionController handlers. |
| SessionController | Internal | Imports Session, User, Lot, SessionService, pagination, logger. |
| SessionService | Internal | Imports User, GuestCard, GuestPayment, errorHandler (ApiError). |
| Session (model) | Internal | Mongoose schema + pre-save. |
| server.js | Internal | `app.use("/api/sessions", sessionRateLimiter, authenticate, sessionRoutes)`. |

### Depth 2 (controller →)

| Node | Type | Notes |
|------|------|--------|
| Session | Model | session_id, user_id, lot_id, status, bill, events, etc. |
| User | Model | user_id, membership_plan, rfid_cards. |
| Lot | Model | lot_id, capacity, ongoing_count. |
| SessionService | Service | resolveUserFromRfid, isMembershipActive, computeGuestBill, resolveGuestRate. |
| lib/pagination | Internal | parsePage, parseLimit. |
| lib/logger | Internal | logger.info, logger.error. |

### Depth 3 (service →)

| Node | Type | Notes |
|------|------|--------|
| User | Model | SessionService resolves user by user_id or rfid_cards. |
| GuestCard | Model | card_id, status 'active' → guest path, DEFAULT_GUEST_USER_ID. |
| GuestPayment | Model | Rate card: currency, is_rate_card, created_at for resolveGuestRate. |
| errorHandler | Middleware | ApiError(statusCode, message) for 400/404/500. |

### External / config

- **mongoose:** Session, User, Lot, GuestCard, GuestPayment, Device models; optional transactions.
- **express-rate-limit:** rateLimitSession middleware (SESSION_RATE_LIMIT_WINDOW_MS, SESSION_RATE_LIMIT_MAX).
- **Env:** DEFAULT_GUEST_USER_ID, RATE_PER_HOUR, MAX_MEMBERSHIP_COVERED_HOURS, ANPR_CONFIDENCE_THRESHOLD, PAGINATION_MAX_LIMIT, SESSION_RATE_LIMIT_*, SESSION_COMPLETION_MODE (operator | kiosk; see `lib/sessionCompletionMode.js`), GATE_OPEN_DURATION_MS (default 5000; used when publishing gate-open to MQTT after session entry).

---

## Visual Diagrams

### Module layout

```mermaid
flowchart TB
  subgraph API
    Client["HTTP Client"]
    Server["Express server"]
  end
  subgraph Middleware
    RateLimit["rateLimitSession"]
    Auth["authenticate"]
  end
  subgraph Session Module
    Routes["SessionRoutes"]
    Controller["SessionController"]
    Service["SessionService"]
  end
  subgraph Models
    Session["Session"]
    User["User"]
    Lot["Lot"]
    GuestCard["GuestCard"]
    GuestPayment["GuestPayment"]
  end

  Client --> Server
  Server --> RateLimit --> Auth --> Routes
  Routes --> Controller
  Controller --> Service
  Controller --> Session
  Controller --> User
  Controller --> Lot
  Service --> User
  Service --> GuestCard
  Service --> GuestPayment
  Session --> MongoDB[(MongoDB)]
  User --> MongoDB
  Lot --> MongoDB
  GuestCard --> MongoDB
  GuestPayment --> MongoDB
```

### Session lifecycle (simplified)

```mermaid
stateDiagram-v2
  [*] --> Entry: createSession / guestEntry
  Entry --> Ongoing: save, lot +1
  Ongoing --> ExitPath: attachPlate (optional), then exit
  ExitPath --> Bill: calculateExitBill or exitFlow
  Bill --> Paid: processPayment or exitFlow
  Paid --> Complete: completeSession or exitFlow
  Ongoing --> Complete: exitOverride
  Complete --> [*]: lot -1
```

### RFID resolution (SessionService)

```mermaid
flowchart LR
  RFID --> Options{user_id?}
  Options -->|yes| UserById[User by user_id]
  Options -->|no| GuestCard{GuestCard active?}
  GuestCard -->|yes| DefaultGuest[DEFAULT_GUEST_USER_ID]
  GuestCard -->|no| Member[User by rfid_cards]
  Member --> Active{Membership active?}
  Active -->|no| Err[ApiError 400]
  Active -->|yes| Return[Return user]
  UserById --> Return
  DefaultGuest --> Return
```

---

## Security Verification (security-patterns)

Verification of the session module against the **security-patterns** skill (auth, authorization, input validation, rate limiting, CORS, secrets, anti-patterns).

### Checklist

| Step | Item | Status | Notes |
|------|------|--------|--------|
| 1 | Authentication | ✅ | All `/api/sessions` go through `authenticate` (JWT Bearer, HS256, algorithms restricted). |
| 2 | Authorization (RBAC) | ✅ | `guest-entry` → `requireRole(['admin','kiosk'])`; `exit-override` → `requireAdmin`; `stale-unpaid` → `requireRole(['admin','kiosk'])`. **Resource-level:** `canAccessSession(req, session)` — admin/kiosk any session; other roles only when `session.user_id === req.user.id`. Applied to all handlers that load by `session_id`; `getAllSessions` filters by `req.user.id` for non-admin/non-kiosk. |
| 3 | Password handling | N/A | Session API does not handle passwords. |
| 4 | Secrets management | ✅ | JWT_SECRET and DEFAULT_GUEST_USER_ID from env; no hardcoded secrets in session code. |
| 5 | Encryption (transit/rest) | ⚠️ Server-level | Session code does not set HTTPS/HSTS; ensure production uses TLS and server enforces redirect + HSTS. |
| 6 | CORS | ⚠️ | `server.js` uses `app.use(cors())` with no config → allows any origin. Prefer explicit allowed origins. |
| 7 | Rate limiting | ✅ | `sessionRateLimiter` on `/api/sessions` (e.g. 60/min per IP via SESSION_RATE_LIMIT_*). |
| 8 | Input validation / anti-patterns | ✅ Partial | **Done:** `session_id` validated with `validateSessionId()` (format `SES` + alphanumeric, max length 32) on all handlers that use `:session_id`. **updateSession** only applies allowlisted fields. **Remaining:** Body/query schema validation (e.g. zod/joi) for other inputs. |

### Findings

#### 1. Resource-level authorization — **Implemented**

- **Issue:** `req.user` is never used in SessionController. Any authenticated user (admin or kiosk) can operate on **any** session by `session_id`: get, update, delete, attachPlate, calculateExitBill, processPayment, completeSession, exitFlow, estimateBill, updatePlate.
- **Risk:** If kiosk tokens are shared or a non-admin role is added later, users could read or modify other users’ sessions.
- **Recommendation:** For non-admin/non-kiosk roles, enforce ownership: e.g. allow get/update/exit only when `session.user_id === req.user.id` (where `req.user.id` is the application user identifier, e.g. `user_id`). Admin/kiosk may be allowed to act on any session by design; document that and keep exit-override admin-only.

#### 2. Mass assignment in `updateSession` — **Implemented**

- **Was:** All body keys were copied onto the session.
- **Now:** Only allowlisted fields are applied: `ALLOWED_UPDATE_FIELDS = ['license_plate', 'gate_id', 'device_id', 'review', 'anpr', 'media']`. `user_id` and `lot_id` may be updated only when `req.user.role` is admin or kiosk (with existence checks). `status`, `bill`, `end_time`, `events`, etc. are no longer accepted from the client.

#### 3. Input validation — **Partially implemented**

- **session_id:** Validated with `validateSessionId(session_id)` (regex `^SES[a-zA-Z0-9]+$`, max length 32) in every handler that uses `req.params.session_id`. Returns 400 with message if invalid.
- **Body/query:** Mongoose validates on save; full schema validation (zod/joi) for body/query not yet added.

#### 4. RFID enumeration — **Implemented**

- **Issue:** `lookupByRfid` (via SessionService.resolveUserFromRfid) returns 400 "Unknown RFID card" when RFID is not in GuestCard or User.rfid_cards, and 200 with data (possibly empty) when RFID is valid. An attacker can distinguish valid vs invalid RFID.
- **Recommendation:** If RFID is considered sensitive, consider returning a generic message for “no session” and “invalid RFID” (e.g. 200 with empty data and same message) so valid RFIDs are not enumerable. Balance with operational needs (e.g. kiosk feedback).

#### 5. Sensitive data in responses

- **Good:** User objects attached to session responses use `USER_SAFE_SELECT = '-password'`. No passwords or raw secrets in session API responses.
- **Note:** Session documents include `bill`, `events`, and `media`; ensure PII in those is acceptable for the roles that can call get/list.

### Summary

- **Auth, rate limiting, and secrets** are in place.
- **Resource-level authorization**, **updateSession allowlist**, **session_id validation**, and **lookupByRfid no-enumeration** are implemented.
- **CORS** and **HTTPS/HSTS** remain server-wide; tighten CORS and ensure production TLS. Optional: add body/query schema validation for remaining inputs.

---

## Additional Insights

- **Session function** in this codebase means the full session capability: entry (member/guest), plate, bill, payment, exit (normal or override), and lookups by plate or RFID. All exposed via `/api/sessions` and implemented across SessionRoutes, SessionController, SessionService, and Session model.
- **SessionController** is the main entry file for HTTP; detailed handler table, error handling, and backend-patterns review live in `knowledge-session-controller.md`.
- **SessionService** keeps controller thin and is unit-testable; used for resolveUserFromRfid (create + lookupByRfid), isMembershipActive, computeGuestBill, resolveGuestRate.
- **Concurrency:** Duplicate ongoing session per user+lot is prevented by both application check and partial unique index; lot capacity is updated with atomic findOneAndUpdate.
- **Idempotency:** Payment handlers accept `idempotency_key`; keys stored in session.payment_idempotency_keys to avoid double charge.

---

## Metadata

| Field | Value |
|-------|--------|
| **Analysis date** | 2026-02-25 |
| **Depth** | 3 (routes → controller/service → models, lib, middleware) |
| **Files touched** | backend/routes/SessionRoutes.js, backend/controllers/SessionController.js, backend/services/SessionService.js, backend/models/Session.js, backend/models/User.js, backend/models/Lot.js, backend/models/GuestCard.js, backend/models/GuestPayment.js, backend/lib/pagination.js, backend/lib/logger.js, backend/middleware/errorHandler.js, backend/middleware/rateLimitSession.js, backend/server.js |

---

## Next Steps

- Use **knowledge-session-controller.md** for per-handler behavior, route table, and backend-patterns checklist.
- Document env vars in a single place (e.g. backend README or .env.example): DEFAULT_GUEST_USER_ID, RATE_PER_HOUR, MAX_MEMBERSHIP_COVERED_HOURS, ANPR_CONFIDENCE_THRESHOLD, SESSION_RATE_LIMIT_*, PAGINATION_MAX_LIMIT, SESSION_COMPLETION_MODE (see feature-session-completion-mode).
- **Security:** Resource-level auth, updateSession allowlist, session_id validation, and lookupByRfid no-enumeration are done. Remaining: CORS allowlist, HTTPS/HSTS in production; optional body/query schema validation.
- Related: Session model pre-save rules; GuestPayment rate card semantics; Lot capacity and drift (e.g. checkSessionLotDrift script).
