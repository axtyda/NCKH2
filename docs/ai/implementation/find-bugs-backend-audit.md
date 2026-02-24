# Find-Bugs: Backend Audit Report

**Scope:** Full backend codebase (no branch diff; audit of current backend).  
**Date:** 2025-02-23  
**Skill:** find-bugs (attack surface + security checklist + verification)

---

## Phase 1: Input Gathering

- **Branch:** `main` (no branch diff; entire backend treated as scope).
- **Files reviewed:** All backend source files under `backend/` (excluding `node_modules`, `.env`, `postman/`, `package-lock.json`).

**List of files reviewed:**

- `server.js`
- `mongodb.js`
- `routes/`: admins.js, deviceRoutes.js, guidanceRoutes.js, kioskRoutes.js, layoutTemplateRoutes.js, LotRoutes.js, membershipRoutes.js, nonMembershipRoutes.js, SessionRoutes.js, SystemLogRoute.js, users.js, zoneRoutes.js, occupancyRoutes.js
- `controllers/`: adminController.js, DeviceController.js, GuidanceController.js, KioskController.js, LayoutTemplateController.js, LotController.js, MembershipController.js, NonMembershipController.js, OccupancyController.js, SessionController.js, SystemLogController.js, UserController.js, ZoneController.js
- `models/`: Admin.js, Device.js, DeviceTelemetry.js, GuestCard.js, LayoutTemplate.js, Lot.js, Membership.js, NonMembership.js, Session.js, SlotOccupancyHistory.js, SystemLog.js, User.js, Kiosk.js
- `services/`: socketService.js, mqttService.js
- `lib/`: lotHelpers.js

---

## Phase 2: Attack Surface Summary

| Area | User inputs | DB operations | Auth | External |
|------|-------------|---------------|------|----------|
| All routes | `req.body`, `req.params`, `req.query` | find/findOne/findOneAndUpdate/save/deleteOne | **None** (no middleware in server.js) | MongoDB, optional MQTT broker |
| adminController | body (incl. password), params.id | Admin find/save/findOneAndUpdate/findOneAndDelete | Login returns admin object; no JWT or session middleware on other routes | - |
| SystemLogController | body._id, body.admin_id, body.action, params.id | findById/findByIdAndDelete/create/save | None | - |
| SessionController | body, params.session_id, query | Session, Lot, User, NonMembership, GuestCard | None | - |
| UserController | body, params.id, params.uid | User find/findById/create/save/findOneAndDelete | None | - |
| LotController | body, params.lot_id, query (page, limit, sort_by, sort_order) | Lot find/findOne/findOneAndUpdate/deleteOne | None | - |
| Others | Various params/query/body | As per knowledge-backend | None | - |

---

## Phase 3 & 4: Checklist and Verification

- **Injection:** No raw SQL; Mongoose used. `sort_by` in LotController is user-controlled and passed to `sort({ [sort_by]: sortOrder })` — could allow sort by arbitrary field (low; validate allowed fields).
- **XSS:** JSON API; no server-rendered HTML. Not applicable.
- **Authentication:** **No auth middleware** on any route. Login endpoint exists but does not issue JWT/session; other admin/user/session/log routes are **unprotected**. → **Critical.**
- **Authorization/IDOR:** Without auth, any client can access/update/delete any resource by ID (sessions, users, admins, system logs, lots, etc.). → **High.**
- **CSRF:** State-changing operations are not protected; no CSRF tokens. Risk depends on deployment (same-site vs cross-origin). → **Medium** (if browser clients use cookies).
- **Race conditions:** Session creation uses atomic `incrementLotOngoingCountIfUnderCapacity` (findOneAndUpdate with `$inc`). deleteSession does not decrement count but only allows delete when status !== 'ongoing'; completed sessions already decremented. → **OK.**
- **Session:** No session fixation/expiration/secure flags implemented (no server-side session). → N/A for now.
- **Cryptography:** bcrypt used for Admin/User password hashing in **pre('save')**; **updateAdmin** uses **findOneAndUpdate(req.body)** and **bypasses pre('save')** → **password can be stored in plaintext**. → **Critical.**
- **Information disclosure:** Several handlers return `error.message` in JSON (e.g. SystemLogController, adminController). createSystemLog destructures `action` without checking → TypeError message can leak. → **Medium/Low.**
- **DoS:** **Unbounded pagination** in LotController (limit from query, no cap) and SessionController (limit from query, no cap). DeviceController and OccupancyController cap limit at 100. getAllSystemLogs returns all logs with no pagination. → **Medium.**
- **Business logic:** User routes: `getUserById` is **unreachable** (shadowed by `getUserByUID`); `updateUser` and `deleteUser` (by id) have **no routes**. SystemLog update/delete use body._id → full IDOR on logs.

---

## Phase 5: Pre-Conclusion Audit

- **Files reviewed:** All listed above; read completely where referenced.
- **Checklist:** Every item above checked; issues or “clean” noted.
- **Could not fully verify:** Whether any reverse proxy or gateway applies auth (not present in repo). Assumed no auth unless added in this codebase.

---

## Findings (Prioritized: Security > Bugs > Quality)

### 1. Admin password updated in plaintext (findOneAndUpdate bypasses bcrypt) — **FIXED**

- **File:Line:** `backend/controllers/adminController.js:41–44` (updated in fix)
- **Severity:** **Critical**
- **Problem:** `updateAdmin` used `Admin.findOneAndUpdate({ admin_id: req.params.id }, req.body, { new: true })`. Mongoose `findOneAndUpdate` does **not** run `pre('save')` hooks, so the Admin model’s bcrypt hash in `pre('save')` was never run. A request with `PUT /api/admins/:id` and body `{ "password": "plaintext" }` could store a **plaintext password**.
- **Evidence:** No use of `findOne()` + `document.set()` + `document.save()` for admin update; no other layer hashing password before update. Verified Admin model uses pre('save') for hashing.
- **Fix:** Either (a) use `Admin.findOne()`, then set only allowed fields (excluding password or hashing password explicitly), then `document.save()`, or (b) keep findOneAndUpdate but strip `password` from the update object and, if password is being updated, hash it (e.g. bcrypt) and set the hashed value in the update object. Prefer (a) so all schema logic (including future hooks) runs.
- **References:** OWASP A02:2021 Cryptographic Failures; Mongoose middleware docs (findOneAndUpdate does not run save middleware).
- **Remediation (2025-02-23):** Implemented Option A in `adminController.js`: `updateAdmin` now uses `findOne()` by `admin_id`, updates only whitelisted fields (`profile`, `user_name`, `password`) from `req.body`, then calls `admin.save({ runValidators: true })` so `pre('save')` hashes the password. Response strips `password` before sending. See `backend/controllers/adminController.js` (constant `UPDATE_ALLOWED`, updated `updateAdmin`).

---

### 2. No authentication on protected operations — **FIXED**

- **File:Line:** `backend/server.js` (no auth middleware); all route modules.
- **Severity:** **Critical**
- **Problem:** No authentication middleware is applied to any route. Admin login returns success and admin data but does not issue a JWT or set a session. Endpoints for users, admins, sessions, system logs, lots, devices, kiosks, etc. are callable by anyone.
- **Evidence:** No `require('auth')` or similar in server.js or in route files; loginAdmin only validates credentials and returns JSON.
- **Fix:** Add authentication (e.g. JWT or session) after login; protect all state-changing and sensitive read endpoints with auth middleware; return 401 for unauthenticated requests. Optionally use role-based checks for admin-only actions.
- **References:** OWASP A01:2021 Broken Access Control, A07:2021 Identification and Authentication Failures.
- **Remediation (2025-02-23):** Implemented JWT (Option A). Added `backend/middleware/auth.js` with `authenticate` (Bearer token verification) and `authUnlessAdminLogin` (skips auth for `POST /api/admins/login`). `loginAdmin` now issues a JWT (sub: admin_id, role: 'admin', 1h expiry), strips password from response, and returns `data: { ...admin, token }`. All routes under `/SystemLog`, `/api/memberships`, `/api/non-memberships`, `/users`, `/api/admins` (except login), `/api/lots`, `/api/lots/:lot_id/zones`, `/api/layout-templates`, `/api/devices`, `/api/kiosks`, `/api/guidance`, `/api/sessions` are protected; unauthenticated requests receive 401. Requires `JWT_SECRET` in `.env`.

---

### 3. IDOR and no authorization on System Log API — **FIXED**

- **File:Line:** `backend/routes/SystemLogRoute.js`; `backend/controllers/SystemLogController.js` (getSystemLogById, updateSystemLog, deleteSystemLog).
- **Severity:** **High**
- **Problem:** System log get/update/delete use `_id` from params or body with no ownership or role check. Any client can read, update, or delete any log by knowing or guessing the ObjectId. getAllSystemLogs returns all logs with no auth.
- **Evidence:** getSystemLogById uses `req.params.id || req.body._id`; updateSystemLog and deleteSystemLog use `req.body._id` only. No middleware or controller check for admin/session.
- **Fix:** Enforce authentication and authorization (e.g. admin-only) for SystemLog routes. Use path parameter for id where possible (e.g. GET/PUT/DELETE `/getSystemLog/:id`) and avoid accepting _id in body for mutating operations to reduce confusion and abuse.
- **References:** OWASP A01:2021 Broken Access Control (IDOR).
- **Remediation (2025-02-23):** Implemented admin-only authorization. Added `requireAdmin` in `backend/middleware/auth.js` (returns 403 if `req.user.role !== 'admin'`). SystemLog routes now use `authenticate, requireAdmin` in `server.js`. Only admins (JWT with `role: 'admin'`) can access getAllSystemLogs, getSystemLogById, updateSystemLog, deleteSystemLog, and createSystemLog.

---

### 4. Unreachable and missing user routes (dead code / inconsistent API) — **FIXED**

- **File:Line:** `backend/routes/users.js:7, 13`
- **Severity:** **High** (bug)
- **Problem:** `router.get("/:uid", getUserByUID)` is declared before `router.get("/:id", getUserById)`. In Express the first matching route wins, so **every** `GET /users/:param` is handled by getUserByUID. **getUserById is never called.** Additionally, `updateUser` and `deleteUser` (which use `req.params.id` and Mongoose `findById`/`findByIdAndDelete`) are **not mounted** anywhere, so update/delete by MongoDB _id are impossible.
- **Evidence:** Route order in users.js; only `get("/:uid")`, `put("/:uid")`, `delete("/:uid")` exist for parameterized routes. No `put("/:id")` or `delete("/:id")`.
- **Fix:** If the API should support both `user_id` (uid) and MongoDB _id: (1) Use distinct paths, e.g. `GET /users/uid/:uid` and `GET /users/id/:id`, or (2) Keep a single GET and resolve in one handler (e.g. try ObjectId then user_id). For update/delete, either add explicit routes for by-id operations (e.g. `PUT /users/id/:id`) or document that only UID-based update/delete are supported and remove the unused updateUser/deleteUser if not needed.
- **References:** N/A (logic bug).
- **Remediation (2025-02-23):** Option A (UID-only API). Removed unreachable `GET /:id` route and dead controller functions `getUserById`, `updateUser`, `deleteUser` from `backend/routes/users.js` and `backend/controllers/UserController.js`. User API is now consistently UID-based: GET/PUT/DELETE use `/:uid` and `user_id` only.

---

### 5. createSystemLog crashes and leaks error message when `action` is missing — **FIXED**

- **File:Line:** `backend/controllers/SystemLogController.js:5–6, 20`
- **Severity:** **Medium**
- **Problem:** Code does `const { admin_id, ip, action } = req.body; const { type, target, oldValue, newValue } = action;`. If `action` is undefined (e.g. body is `{}` or `{ admin_id, ip }`), the second line throws (e.g. "Cannot read properties of undefined (reading 'type')"). The catch returns `error.message` in the JSON response, leaking internal detail.
- **Evidence:** No guard for `action` before destructuring; response includes `error: error.message`.
- **Fix:** Validate required fields (e.g. `action` and optionally its shape) before destructuring. Return a generic client message (e.g. "Invalid request: action required") and log the full error server-side only; avoid sending `error.message` to the client.
- **References:** OWASP A04:2021 Insecure Design / information disclosure.
- **Remediation (2025-02-23):** Option B. In `createSystemLog`: validate `action` is present and an object before destructuring; return 400 with "Invalid request: action required" when missing; in catch, log error server-side and respond with generic "Error creating system log" only. Removed `error.message` from all SystemLog controller catch blocks (getAllSystemLogs, getSystemLogById, updateSystemLog, deleteSystemLog); each logs the error and returns a generic message only.

---

### 6. Unbounded pagination (DoS) and unbounded list — **FIXED**

- **File:Line:** `backend/controllers/LotController.js:49–50`; `backend/controllers/SessionController.js:190`; `backend/controllers/SystemLogController.js:28`
- **Severity:** **Medium**
- **Problem:** getAllLots uses `parseInt(limit)` with no maximum (e.g. `limit=1000000`). getAllSessions uses `limitNum = Math.max(1, parseInt(limit, 10) || 10)` with no cap. getAllSystemLogs returns `SystemLog.find().sort(...)` with no pagination, so all logs are loaded into memory.
- **Evidence:** DeviceController and OccupancyController use `Math.min(100, ...)`; LotController and SessionController do not. SystemLogController has no skip/limit.
- **Fix:** Cap `limit` (e.g. max 100 or 200) in LotController and SessionController (e.g. `limitNum = Math.min(100, Math.max(1, parseInt(limit, 10)) || 10)`). Add pagination (and optionally auth) to getAllSystemLogs.
- **References:** OWASP A04:2021 Insecure Design (DoS / resource exhaustion).
- **Remediation (2025-02-23):** Option C (configurable cap). Added `backend/lib/pagination.js` with `getMaxLimit()` reading `PAGINATION_MAX_LIMIT` from env (default 100), plus `parseLimit(raw, defaultLimit)` and `parsePage(raw, defaultPage)`. LotController and SessionController now use these helpers so `limit` is capped. getAllSystemLogs now supports `page` and `limit` query params, uses the same cap, and returns `{ data, pagination }` (breaking change for clients that expected a bare array; they should use `response.data`). Optional: set `PAGINATION_MAX_LIMIT` in `.env` to override the default (e.g. 200).

---

### 7. User-controlled sort field in getAllLots — **FIXED**

- **File:Line:** `backend/controllers/LotController.js:40, 46`
- **Severity:** **Low**
- **Problem:** `sort_by` comes from `req.query` and is used as `sort({ [sort_by]: sortOrder })`. Any string (e.g. `sort_by=role`, or a long string) is accepted. This can lead to sort by unintended fields or, in some drivers, odd behavior. Not a direct injection but weak input validation.
- **Evidence:** No allowlist of sortable fields.
- **Fix:** Allowlist allowed sort fields (e.g. `created_at`, `lotName`, `capacity`) and default to a safe field if invalid.
- **References:** Defense in depth / input validation.
- **Remediation (2025-02-23):** Added `ALLOWED_SORT_FIELDS` in LotController (created_at, updated_at, lotName, lot_id, address, capacity, ongoing_count). `sort_by` from query is validated against the allowlist; invalid or non-string values fall back to `created_at`.

---

## Summary

| Severity | Count | Remediated |
|----------|--------|------------|
| Critical | 2 (plaintext admin password, no authentication) | 2 (admin password + JWT auth applied 2025-02-23) |
| High     | 2 (SystemLog IDOR, user routes dead/missing) | 2 (SystemLog IDOR + user routes 2025-02-23) |
| Medium   | 2 (createSystemLog crash/leak, unbounded pagination/lists) | 2 (createSystemLog + error leak, pagination cap 2025-02-23) |
| Low      | 1 (sort_by validation) | 1 |

**Completed remediation:** Finding #1 (admin password plaintext), Finding #2 (no authentication), Finding #3 (SystemLog IDOR / no authorization), Finding #4 (user routes dead/missing), Finding #5 (createSystemLog crash + error.message leak), Finding #6 (unbounded pagination/lists), and Finding #7 (sort_by validation) — see remediation notes in those sections.
