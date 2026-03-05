# Knowledge: Session Controller

## Overview

**Entry point:** `backend/controllers/SessionController.js`  
**Purpose:** Express controller that implements the **parking session** lifecycle: entry (member or guest), plate/ANPR attachment, bill calculation, payment, and exit. It is the main API for creating sessions, resolving RFID (member vs guest card), computing guest fees from GuestPayment rate cards, processing payments (with idempotency), and completing or overriding exits. All session routes are protected by the `authenticate` middleware, and `/api/sessions` additionally goes through the `memberHistoryGuard` middleware that enforces the mobile history/receipts membership rules.  
**Language:** Node.js (CommonJS)  
**High-level behavior:** Receives HTTP requests from `SessionRoutes`, validates input and resolves user/lot by custom IDs (`user_id`, `lot_id`). Uses **Session**, **User**, **Lot**, **GuestCard**, and **GuestPayment** models. Manages lot `ongoing_count` atomically on entry/exit. Supports membership-based zero charge (honoured at entry) and guest billing via fixed amount, `rate_per_hour`, or latest GuestPayment rate card. Returns JSON with consistent `message` / `data` (and `pagination` for list).

---

## Implementation Details

### Exports (handlers)

| Handler | Method | Route (in SessionRoutes) | Description |
|--------|--------|---------------------------|-------------|
| `unifiedEntry` | POST | `POST /api/sessions/entry` | **Unified booth entry:** body `RFID`, `lot_id`, **`gate_id`** (required), optional `device_id`. Resolves user from RFID (GuestCard → guest; User.rfid_cards → member), sets `entry_mode` internally, delegates to `createSession`. Returns 503 if gate has gate_controller Device and MQTT unavailable. RBAC: admin/kiosk. |
| `createSession` | POST | `POST /api/sessions` | Create session: supports `entry_mode` (`auto` default, `guest`, `member`). Resolves user from RFID (GuestCard or member `rfid_cards`) or explicit `user_id` for guest mode, validates lot, enforces one ongoing session per user per lot, atomically increments lot capacity; sets `membership_covered_at_entry` and optionally initialises a guest bill. |
| `getAllSessions` | GET | `GET /api/sessions` | List sessions with optional `status`, `user_id`, `lot_id`; pagination and sort; attach user & lot to each, then project to a mobile-safe summary DTO (MobileSessionSummary) for mobile clients. |
| `getSessionBySessionId` | GET | `GET /api/sessions/:session_id` | Get one session by `session_id`; attach user & lot, then project to a mobile-safe detail/receipt DTO (MobileSessionDetail) for mobile clients. |
| `updateSession` | PUT | `PUT /api/sessions/:session_id` | Update session; forbid complete→ongoing; validate user_id/lot_id if changed. |
| `deleteSession` | DELETE | `DELETE /api/sessions/:session_id` | Delete session only if not ongoing. |
| `attachPlate` | POST | `POST /api/sessions/:session_id/attach-plate` | Attach license plate, ANPR, entry media; set `review.needs_review` from confidence threshold. |
| `calculateExitBill` | POST | `POST /api/sessions/:session_id/calculate-bill` | Compute bill (membership → 0; else amount or rate × hours). When both `amount` and `rate_per_hour` are sent, precedence is env `BILL_PREFER_FIXED_WHEN_BOTH` (default true → use fixed). Store exit media, set bill status unpaid. |
| `processPayment` | POST | `POST /api/sessions/:session_id/payment` | Mark bill paid (idempotent with `idempotency_key`); validate payment method for non-membership. |
| `completeSession` | POST | `POST /api/sessions/:session_id/complete` | Set end_time, status complete; decrement lot `ongoing_count`. Requires bill paid. |
| `guestEntry` | POST | `POST /api/sessions/guest-entry` | Thin wrapper over `createSession` that forces `entry_mode='guest'`. Body: `RFID`, `lot_id`, **`gate_id`** (required), optional `user_id`, `device_id`. If `user_id` omitted, guest user is resolved from RFID (must be a GuestCard). Returns 503 if gate has gate_controller and MQTT unavailable. RBAC: admin/kiosk; initialises a guest session with unpaid bill. |
| `lookupByPlate` | GET | `GET /api/sessions/lookup-by-plate?license_plate=` | Find ongoing sessions by plate (license_plate or anpr.plate). |
| `lookupByRfid` | GET | `GET /api/sessions/lookup-by-rfid?rfid=&lot_id=` | Find ongoing sessions by RFID at exit: resolve RFID to user (guest or member), then list ongoing sessions for that user (optionally filtered by lot_id); attaches user & lot; returns 200 with empty `data` when there is no ongoing session for a valid RFID and 400 for unknown RFID. |
| `exitOverride` | POST | `POST /api/sessions/:session_id/exit-override` | Staff override: complete session without normal payment (reason, admin_id, amount_paid in events). |
| `exitFlow` | POST | `POST /api/sessions/:session_id/exit` | Atomic exit: compute bill, apply payment (if guest), complete session and decrement lot in one call. |
| `estimateBill` | GET | `GET /api/sessions/:session_id/estimate-bill` | Return estimated amount and duration for ongoing session (membership → 0). |
| `updatePlate` | POST | `POST /api/sessions/:session_id/update-plate` | Manual plate correction; optional reason in review.notes. |
| `getStaleUnpaid` | GET | `GET /api/sessions/stale-unpaid` | List ongoing sessions with unpaid bill and `bill.calculated_at` older than `threshold_minutes` (default 30). |

**Route order note:** In `SessionRoutes`, `GET /lookup-by-plate`, `GET /stale-unpaid`, `POST /entry`, and `POST /guest-entry` are registered **before** `/:session_id` so they are not matched by the `session_id` param.

### Core logic and execution flow

- **unifiedEntry:** Body: `RFID`, `lot_id`, **`gate_id`** (required), optional `device_id`. Calls `SessionService.resolveUserFromRfid(RFID)` with no `user_id`; sets `entry_mode = 'guest'` if resolved user is `DEFAULT_GUEST_USER_ID`, else `'member'`. Sets `req.body.user_id` and `req.body.entry_mode`, then delegates to `createSession`.
- **createSession:** Body: `lot_id`, `RFID`, **`gate_id`** (required); optional `user_id`, `device_id`, `entry_mode`. Gate must exist in lot; if gate has gate_controller Device and MQTT unavailable → 503.  
  - `entry_mode='auto'` (default): if RFID is in GuestCard (active) → use `DEFAULT_GUEST_USER_ID`; else find User by `rfid_cards` and require active membership.  
  - `entry_mode='guest'`: if `user_id` provided, use that user; else resolve guest from RFID (GuestCard must exist for that RFID; then use `DEFAULT_GUEST_USER_ID`). Initialise `bill` as `{ currency: 'VND', status: 'unpaid', amount: 0 }`. Concurrent entry prevention per **card+lot**: at most one ongoing session per `(RFID, lot_id)` for guests.  
  - `entry_mode='member'`: behaves like `auto` but semantically indicates a member flow (resolution still via RFID or explicit `user_id`). For member/auto flows, concurrent entry prevention is per **user+lot**: at most one ongoing session per `(user_id, lot_id)`.  
  In all modes: validate lot and gate; enforce the appropriate “one ongoing session” rule (guest: card+lot; member/auto: user+lot) with a partial unique index on `{ user_id, lot_id, RFID, status: 'ongoing' }`; call `incrementLotOngoingCountIfUnderCapacity` (409 if full). Set `membership_covered_at_entry` from current membership where applicable. Create Session with entry event. Publish `open_gate` to MQTT `parking/gates/{gate_id}/control`. Respond with session + user + lot.
- **getAllSessions:** Query: `status`, `user_id`, `lot_id`, `page`, `limit`, `sort_by` (default `createdAt`), `sort_order`. Build query, sort, paginate with `parsePage`/`parseLimit`; `Promise.all([ find, countDocuments ])`; `attachUserAndLotToSessions`; map each session to a `MobileSessionSummary` DTO; return `{ message, data: MobileSessionSummary[], pagination }`.
- **getSessionBySessionId:** Load session by `session_id`; 404 if missing; attach user and lot; map to a `MobileSessionDetail` DTO (including receipt and membership coverage information); return `{ message, data: MobileSessionDetail }`.
- **updateSession:** Load by `session_id`; disallow status change complete→ongoing; if `user_id`/`lot_id` changed, validate existence and assign; apply other body keys (except `session_id`); save (triggers pre-save validations).
- **deleteSession:** Load by `session_id`; reject if status ongoing; `Session.deleteOne({ session_id })`.
- **attachPlate:** Body: `license_plate`, `anpr`, `media`, `gate_id`, `device_id`. Update session.license_plate, session.anpr, session.media (entry), session.review (needs_review from ANPR_CONFIDENCE_THRESHOLD); push `plate_attached` event.
- **calculateExitBill:** Body: `amount`, `rate_per_hour`, `media`. Compute duration; if `membership_covered_at_entry` or current membership active → amount 0. Else: **precedence** when both amount and rate_per_hour are sent is env **`BILL_PREFER_FIXED_WHEN_BOTH`** (default true → use fixed amount; false → use rate). Otherwise: use provided amount (if valid), or rate_per_hour, or env RATE_PER_HOUR, or latest GuestPayment (is_rate_card then fallback by currency) sorted by `created_at`; hours = ceil(ms / 1h); amount = hours × rate. Store exit media; set session.bill (amount, status unpaid, calculated_at, amount_source); push `bill_calculated`; save.
- **processPayment:** Body: `method`, `payment_data`, `idempotency_key`. Require unpaid bill. If idempotency_key already in session.payment_idempotency_keys → 200 idempotent. If membership covers → mark paid. Else require method in allowlist; set receipt (amount, method, transaction_id); mark paid; push idempotency_key; push `payment_received`.
- **completeSession:** Require bill paid; set end_time, status complete; push `completed`; save; `decrementLotOngoingCount(lot_id)`. Uses `runWithOptionalTransaction`: when MongoDB is a replica set, both save and decrement run in a transaction; on standalone (e.g. local dev), the same operations run without a transaction so the endpoint works without replica set.
- **guestEntry:** Body: RFID, lot_id, **gate_id** (required); optional user_id, device_id. If `user_id` omitted, guest user is resolved from RFID (must be a GuestCard; 400 if not). Returns 503 if gate has gate_controller Device and MQTT unavailable. Wrapper that sets `entry_mode='guest'` and delegates to `createSession`. RBAC: `requireRole(['admin','kiosk'])`. Returns created session with attached user & lot.
- **lookupByPlate:** Query `license_plate`; find ongoing where license_plate or anpr.plate match (uppercase); attach user & lot.
- **exitOverride:** Set end_time, status complete, bill.status paid; push `exit_override` with reason, admin_id, amount_paid; save; decrement lot. Uses `runWithOptionalTransaction` (replica set → transaction; standalone → same ops without transaction).
- **exitFlow:** Single-call exit: compute bill (same logic as calculateExitBill), set bill; if guest and amount > 0, set receipt and payment (with optional idempotency_key); set end_time, status complete; push events; save; decrement lot. Uses `runWithOptionalTransaction` (replica set → transaction; standalone → same ops without transaction).
- **estimateBill:** For ongoing session; if membership at entry → amount 0; else rate from query/env/GuestPayment, hours from now−start_time; return amount, currency, duration_minutes, rate_per_hour.
- **updatePlate:** Body: license_plate, reason; update session.license_plate and anpr.plate; append reason to review.notes; push `plate_updated`.
- **getStaleUnpaid:** Query `threshold_minutes` (default 30); find ongoing, bill.status unpaid, bill.calculated_at ≤ (now − threshold); attach user & lot.

### Key patterns

- **Stable API identifiers:** Sessions keyed by `session_id`; users/lots by `user_id`/`lot_id` (custom string fields).
- **Membership billing with optional cap:** `membership_covered_at_entry` is set at entry and combined with current membership status on exit. When `MAX_MEMBERSHIP_COVERED_HOURS` is unset or `0`, membership can cover the full session; when it is `> 0`, sessions longer than this duration are treated as guest for billing (full stay charged as guest in the first implementation).
- **Guest rate resolution:** Order: body `amount` → body/env `rate_per_hour` → GuestPayment.findOne (is_rate_card: true, currency) .sort(created_at -1) → GuestPayment fallback by currency; `amount` from GuestPayment (Decimal128) converted via `Number()` for arithmetic. The effective rate and source are snapshotted into `bill.rate_per_hour_used` and `bill.amount_source`.
- **Capacity:** `incrementLotOngoingCountIfUnderCapacity` uses `$expr` so increment is atomic only when under capacity; `decrementLotOngoingCount` on complete/exitOverride/exitFlow.
- **Optional transactions:** `runWithOptionalTransaction(callback)` runs the callback inside `mongoose.startSession()` + `withTransaction()` when the MongoDB deployment supports transactions (replica set or mongos). If the server returns "Transaction numbers are only allowed on a replica set member or mongos" (e.g. standalone local MongoDB), the same callback is run without a session so complete/exit/override work in dev without a replica set.
- **Idempotency:** `payment_idempotency_keys` array on Session; duplicate key → 200 without double charge.
- **Events:** `pushSessionEvent(session, type, payload)` appends to session.events (entry, plate_attached, bill_calculated, payment_received, completed, exit_override, plate_updated).
- **Pagination:** `parsePage`, `parseLimit` from `../lib/pagination` for list.
- **Response shape:** Success: `{ message, data? }`; list: `pagination: { current_page, total_pages, total_items, items_per_page }`. For mobile history/receipts, `data` is either `MobileSessionSummary[]` (list) or `MobileSessionDetail` (detail) as described above. Errors: `{ message, error? }` with 400/404/409/500.

### Error handling

- Try/catch in every handler; 500 on unexpected errors; 400 for validation/business rules (e.g. missing params, invalid method, bill not paid, gate not found in lot); 404 for session/user/lot not found; 409 for conflict (already ongoing, lot full); **503** when gate has gate_controller Device but MQTT is unavailable (`GATE_CONTROL_UNAVAILABLE`). Mongoose ValidationError mapped to 400 with error.message.

### Security and performance

- **Auth:** All routes under `app.use("/api/sessions", sessionRateLimiter, authenticate, memberHistoryGuard, sessionRoutes)`. `memberHistoryGuard` allows admin/kiosk unconditionally, and for other roles enforces that the user has an active membership and at least one RFID card before granting access to session history/receipts.
- **Concurrency:** Lot capacity updated with atomic findOneAndUpdate ($inc + $expr); no cross-session locking. Idempotency keys prevent double payment on retry.
- **Sensitive data:** receipt and bill stored on Session; no card numbers in code (method only). exit_override allows staff to complete without payment (reason/admin_id in events for audit).

---

## Dependencies

### Incoming (what SessionController uses)

| Dependency | Type | Usage |
|------------|------|--------|
| `../models/Session` | Internal | Mongoose model: session_id, RFID, user_id, lot_id, status, start_time, end_time, bill (amount Decimal128, currency, status, calculated_at, receipt), membership_covered_at_entry, payment_idempotency_keys, events, anpr, media, review, etc. |
| `../models/User` | Internal | Resolve user by user_id; check membership_plan (status, start_date, end_date) and rfid_cards. |
| `../models/Lot` | Internal | Resolve lot by lot_id; atomic increment/decrement ongoing_count. |
| `../models/GuestPayment` | Internal | Latest rate card by currency (and is_rate_card) for guest billing; index (currency, created_at). |
| `../models/GuestCard` | Internal | Check card_id + status 'active' to treat RFID as guest. |
| `../models/Device` | Internal | Check if gate has gate_controller (503 when MQTT unavailable for automatic gates). |
| `../lib/lotHelpers` | Internal | getGateFromLot to validate gate exists in lot. |
| `../services/mqttService` | Internal | isAvailable(), publish() for gate-open after session creation. |
| `../lib/pagination` | Internal | parsePage(raw, defaultPage), parseLimit(raw, defaultLimit) for getAllSessions. |

### Outgoing (who uses SessionController)

| Consumer | Usage |
|----------|--------|
| `backend/routes/SessionRoutes.js` | Mounts all handlers; router used as sessionRoutes. |
| `backend/server.js` | `app.use("/api/sessions", authenticate, sessionRoutes)` — all `/api/sessions` and `/api/sessions/:session_id/*` go through this controller. |

### Related (same domain, not direct imports)

- **Membership / GuestPayment (NonMembershipController):** GuestPayment holds rate cards and optional payment records; SessionController only reads GuestPayment for rate. See `knowledge-membership-controller.md`.
- **LotController:** Lot.ongoing_count is updated by SessionController on entry/exit; Lot is read for validation and list population.
- **KioskController / GuidanceController:** May consume session or lot data for kiosk/wayfinding flows.

---

## Visual Diagrams

### Request flow (high level)

```mermaid
flowchart LR
  Client -->|HTTP| Server
  Server -->|authenticate| SessionRoutes
  SessionRoutes --> SessionController
  SessionController --> Session
  SessionController --> User
  SessionController --> Lot
  SessionController --> GuestPayment
  SessionController --> GuestCard
  Session --> MongoDB
  User --> MongoDB
  Lot --> MongoDB
  GuestPayment --> MongoDB
  GuestCard --> MongoDB
```

### Session lifecycle (entry → exit)

```mermaid
stateDiagram-v2
  [*] --> Entry: createSession / guestEntry
  Entry --> Ongoing: session saved, lot count +1
  Ongoing --> PlateAttached: attachPlate (optional)
  Ongoing --> BillCalculated: calculateExitBill
  BillCalculated --> Unpaid: bill.status unpaid
  Unpaid --> Paid: processPayment (or exitFlow pays)
  Paid --> Complete: completeSession (or exitFlow)
  Ongoing --> Complete: exitOverride
  Complete --> [*]: lot count -1
```

### Bill computation (guest path)

```mermaid
sequenceDiagram
  participant C as SessionController
  participant U as User
  participant GP as GuestPayment
  participant S as Session

  C->>S: Load session, get start_time
  C->>U: Check membership (entry or current)
  alt membership active and duration within MAX_MEMBERSHIP_COVERED_HOURS (or cap disabled)
  C->>C: computedAmount = 0, amountSource = "membership"
  else guest
    C->>C: amount from body?
    alt yes
      C->>C: computedAmount = amount, amountSource = "fixed"
    else
      C->>GP: findOne({ currency }).sort(created_at -1)
      GP-->>C: rateCard.amount (Decimal128)
      C->>C: rate = Number(amount), hours = ceil(ms/1h), computedAmount = hours * rate, amountSource = "hourly" or "rate_card"
    end
  end
  C->>S: session.bill = { amount, status, calculated_at, rate_per_hour_used, amount_source }
  C->>S: save()
```

---

## Additional Insights

- **Member vs guest at entry:** If RFID is in a User's `rfid_cards`, the user must have an active membership (status 'yes', start_date/end_date in range); otherwise the client must use a GuestCard and DEFAULT_GUEST_USER_ID for guests.
- **Guest entry:** `guestEntry` does not check GuestCard; it trusts the caller to pass a guest user_id. `createSession` with RFID only infers guest when RFID is in GuestCard.
- **Stale unpaid:** Intended for ops to find sessions that had bill calculated but not paid (e.g. driver left); threshold_minutes configurable via query.
- **Receipt amount:** Session.bill and receipt use Decimal128 in schema; controller often assigns computedAmount (number) which Mongoose casts. processPayment/exitFlow set receipt.amount from session.bill.amount.
- **Sort in getAllSessions:** sort_by is not allowlisted; client can pass any field (e.g. createdAt). Consider allowlisting to avoid abuse (see LotController pattern).

---

## Backend Patterns Review

Review of `SessionController.js` against the **backend-patterns** skill (REST, repository/service layers, query optimization, N+1, transactions, error handling, auth, rate limiting, logging).

### What aligns well

| Pattern | Finding |
|--------|--------|
| **RESTful API structure** | Resource-based URLs (`/api/sessions`, `/api/sessions/:session_id`, sub-resource actions like `/attach-plate`, `/calculate-bill`). Query params used for filtering (`status`, `user_id`, `lot_id`), pagination (`page`, `limit`), and sort (`sort_by`, `sort_order`). |
| **N+1 prevention** | `attachUserAndLotToSessions` batches users and lots by `user_id` / `lot_id` and attaches in memory — no per-session DB calls. |
| **List query performance** | `getAllSessions` uses `Promise.all([ find, countDocuments ])` so list and count run in parallel. |
| **Pagination** | `parsePage` and `parseLimit` from `lib/pagination` cap limit and normalize page (DoS mitigation). |
| **Idempotency** | Payment supports `idempotency_key` to avoid double charge on retry. |
| **Atomic capacity** | Lot capacity uses `findOneAndUpdate` with `$expr` so increment only happens when under capacity. |
| **Auth** | All session routes go through `authenticate` middleware in `server.js`. |

### Gaps and recommendations (implemented)

| Area | Issue | Recommendation (backend-patterns) | Status |
|------|--------|-----------------------------------|--------|
| **Sort allowlist** | `getAllSessions` uses `sort_by` from query with no allowlist. | Allowlist `sort_by` (e.g. `createdAt`, `start_time`, `session_id`, `status`, `updatedAt`) and default to a safe field. | Done: `ALLOWED_SORT_FIELDS` in SessionController; list uses `createdAt` default. |
| **Query optimization** | Full documents always loaded for list. | Use `.select()` to exclude large fields (`events`, `media`) on list endpoints. | Done: `LIST_SELECT_EXCLUDE = '-events -media'` for getAllSessions, getStaleUnpaid, lookupByPlate. |
| **Multi-step consistency** | Session completion and lot decrement are separate; decrement failure leaves inconsistent state. | Use a MongoDB **transaction** so both commit or roll back together. | Done: completeSession, exitFlow, exitOverride use `runWithOptionalTransaction()` — transaction when MongoDB is replica set/mongos; on standalone (e.g. local dev), same ops run without transaction so flows work without replica set. |
| **Centralized error handling** | Per-handler try/catch with varying response shapes. | Centralized `errorHandler` mapping ValidationError → 400, ApiError → statusCode, unknown → 500. | Done: `middleware/errorHandler.js`; handlers call `next(error)`. |
| **Structured logging** | console.log/console.error with no requestId or structure. | JSON logs with timestamp, level, message, requestId, method, path. | Done: `lib/logger.js`; `middleware/requestId.js`; handlers use logger.info/logger.error with req.id. |
| **RBAC for sensitive actions** | exitOverride callable by any authenticated user. | Protect with `requireAdmin` (or permission). | Done: `SessionRoutes` uses `requireAdmin` on `POST /:session_id/exit-override`. |
| **Rate limiting** | No rate limiting. | Rate limit create/payment/exit (per IP or user). | Done: `middleware/rateLimitSession.js` (express-rate-limit); applied to `/api/sessions` in server.js. |
| **Repository / service layer** | Controller embeds membership and bill logic. | Optional SessionService for `computeGuestBill`, `resolveUserFromRfid`. | Done: `services/SessionService.js` with resolveUserFromRfid, computeGuestBill, isMembershipActive, resolveGuestRate; controller uses it. |

### Summary

SessionController now implements all recommended backend-patterns improvements: **allowlist sort_by**, **.select() for lists**, **transactions for complete/exit/override** (with standalone MongoDB fallback via `runWithOptionalTransaction`), **centralized error handling**, **structured logging**, **RBAC for exitOverride**, **rate limiting** on session routes, and a **SessionService** for user resolution and guest bill computation.

---

## Metadata

| Field | Value |
|-------|--------|
| **Date** | 2026-02-25 |
| **Depth** | 3 (controller → routes, models, pagination → mongoose/env) |
| **Files touched** | backend/controllers/SessionController.js, backend/routes/SessionRoutes.js, backend/models/Session.js, backend/models/User.js, backend/models/Lot.js, backend/models/GuestPayment.js, backend/models/GuestCard.js, backend/lib/pagination.js, backend/lib/logger.js, backend/middleware/errorHandler.js, backend/middleware/requestId.js, backend/middleware/rateLimitSession.js, backend/services/SessionService.js, backend/server.js (referenced) |

---

## Next Steps

- Document env vars: DEFAULT_GUEST_USER_ID, RATE_PER_HOUR, ANPR_CONFIDENCE_THRESHOLD, SESSION_RATE_LIMIT_WINDOW_MS, SESSION_RATE_LIMIT_MAX, and optional pagination caps.
- Related deep dives: Session model schema and pre-save hooks; GuestPayment rate card semantics (knowledge-membership-controller.md).
- Add unit/integration tests for SessionController and SessionService (createSession, computeGuestBill, exitFlow, error handler).
