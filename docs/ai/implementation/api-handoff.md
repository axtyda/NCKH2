# API Handoff: Parking Lot Management Backend

## Business Context

Backend serves four frontend surfaces: **Admin web** (lots, zones, devices, users, config, sessions, audit), **Entry kiosk** (RFID scan → session creation), **Exit kiosk** (lookup, bill, payment, complete), and **Guidance/signage** (available slots, assign, route). All API routes except health and admin login require JWT in `Authorization: Bearer <token>`. Roles: `admin`, `kiosk`; session entry/exit and occupancy report require `admin` or `kiosk` where noted. CORS is config-driven; frontend must send `credentials: true` for cookie/auth if used.

---

## Base URL & Auth

- **Base URL**: Same origin as backend (e.g. `http://localhost:3000`). No path prefix.
- **Auth**: `Authorization: Bearer <jwt>`. Obtain JWT via `POST /api/admins/login`. `req.user` has `{ id, role }` (`role`: `admin` | `kiosk`).
- **Error shape**: `{ message: string, error?: string, stack?: string }` with appropriate HTTP status. Validation often adds `errors` array.

---

## Endpoints

### Health

#### GET /
- **Purpose**: Health check.
- **Auth**: Public.
- **Response (200)**: `{ "status": "ok" }`

---

### Admins

#### POST /api/admins/login
- **Purpose**: Admin login; returns JWT.
- **Auth**: Public (rate-limited).
- **Request**: `{ "user_name": string, "password": string }`
- **Response (200)**: `{ "message": string, "data": { "token": string, "admin_id": string, ... } }`
- **Error**: 401 invalid credentials; 429 rate limit.

#### POST /api/admins
- **Purpose**: Create admin.
- **Auth**: JWT (authUnlessAdminLogin: any authenticated).
- **Request**: `{ "user_name": string, "password": string, "profile": { "full_name", "phone", "email", "address?", "sex?", "date_of_birth?" } }`
- **Response (201)**: `{ "message", "data": { "admin_id", ... } }`

#### GET /api/admins
- **Auth**: JWT.

#### GET /api/admins/:id
- **Auth**: JWT.

#### PUT /api/admins/:id
- **Auth**: JWT. Body: profile updates.

#### DELETE /api/admins/:id
- **Auth**: JWT.

---

### Lots

#### GET /api/lots
- **Purpose**: List lots with pagination. Default filter: `status: 'active'`.
- **Auth**: JWT.
- **Query**: `page`, `limit`, `sort_by`, `sort_order`, `status` (e.g. `all`, `archived`).
- **Response (200)**: `{ "message", "data": Lot[], "pagination": { "current_page", "total_pages", "total_items", "items_per_page" } }`

#### POST /api/lots
- **Purpose**: Create lot.
- **Auth**: JWT + admin.
- **Request**: `{ "lotName": string, "address": string, "capacity": number }`
- **Response (201)**: `{ "message", "data": { "lot_id", ... } }`

#### GET /api/lots/:lot_id
- **Auth**: JWT.

#### PUT /api/lots/:lot_id
- **Auth**: JWT + admin. Body: allowlist (e.g. lotName, address, capacity).

#### DELETE /api/lots/:lot_id
- **Auth**: JWT + admin. Soft delete (sets `status: 'archived'`).

---

### Zones (under lot)

Base path: **/api/lots/:lot_id/zones**

#### GET /api/lots/:lot_id/zones
- **Auth**: JWT. Returns zones array.

#### POST /api/lots/:lot_id/zones
- **Purpose**: Create zone (optionally with mapLayout, slots, gates).
- **Auth**: JWT + admin.
- **Request**: `{ "zoneName", "floor", "totalSpace", "dimensions?", "mapLayout?", "gates?" }`. See zone/layout docs for layoutData and slots shape.

#### GET /api/lots/:lot_id/zones/:zone_id
- **Auth**: JWT.

#### PUT /api/lots/:lot_id/zones/:zone_id
- **Auth**: JWT + admin. Body: zone fields (e.g. zoneName, totalSpace).

#### PATCH /api/lots/:lot_id/zones/:zone_id/layout
- **Purpose**: Update zone layout (layoutData, slots). Admin only.
- **Auth**: JWT + admin.

#### DELETE /api/lots/:lot_id/zones/:zone_id
- **Auth**: JWT + admin.

#### GET /api/lots/:lot_id/zones/:zone_id/slots
- **Auth**: JWT.

#### POST /api/lots/:lot_id/zones/:zone_id/slots
- **Purpose**: Create one slot in zone (standalone). Admin only.
- **Auth**: JWT + admin.
- **Request**: `{ "slotNumber": string (digits), "position": { "row", "column" }, "slot_type", "status" }`

#### PATCH /api/lots/:lot_id/zones/:zone_id/slots/:slot_id
- **Auth**: JWT. Body: e.g. `{ "status", "slot_type" }`.

#### GET /api/lots/:lot_id/zones/:zone_id/slots/:slot_id/occupancy
- **Purpose**: Paginated occupancy history for slot.
- **Auth**: JWT.
- **Query**: `page`, `limit`.

#### POST /api/lots/:lot_id/zones/:zone_id/slots/:slot_id/occupancy
- **Purpose**: Report occupancy (IoT/kiosk). Updates slot isOccupied/status; emits Socket.IO `slot_occupancy` to lot room.
- **Auth**: JWT + role `admin` or `kiosk`.
- **Request**: `{ "status": "occupied"|"available", "detection_confidence?", "sensor_id?", "detector_id?" }`
- **Response (201)**: `{ "message", "data": { "occupancy_history_id", ... } }`

---

### Layout templates

#### GET /api/layout-templates
- **Auth**: JWT.

#### GET /api/layout-templates/:template_id
- **Auth**: JWT.

#### POST /api/layout-templates
- **Auth**: JWT. Body: `{ "template_id", "layout_type", "dimensions", "slot_pattern" }`.

---

### Devices

#### POST /api/devices
- **Auth**: JWT + admin.
- **Request**: `{ "name", "target": { "kind": "gate"|"slot", "lot_id", "zone_id?", "slot_id?" }, "status"? }`

#### GET /api/devices
- **Auth**: JWT.

#### GET /api/devices/:device_id
- **Auth**: JWT.

#### PUT /api/devices/:device_id
- **Auth**: JWT + admin.

#### DELETE /api/devices/:device_id
- **Auth**: JWT + admin.

#### POST /api/devices/:device_id/control
- **Purpose**: Send command to device (e.g. open gate).
- **Request**: `{ "command": string, "params"?: object }`

#### GET /api/devices/:device_id/status
- **Auth**: JWT.

#### POST /api/devices/:device_id/telemetry
- **Request**: `{ "metrics": object }`

#### POST /api/devices/:device_id/pair
- **Purpose**: Pair device to target (slot/gate). Admin only; upserts device if not exists.
- **Auth**: JWT + admin.
- **Request**: `{ "kind": "slot"|"gate", "lot_id", "zone_id?", "slot_id?" }`

---

### Kiosks

#### POST /api/kiosks
- **Request**: `{ "device_id?", "lot_id", "zone_id?", "kiosk_type": "entry"|"exit" }`

#### GET /api/kiosks
#### GET /api/kiosks/:kiosk_id
#### PUT /api/kiosks/:kiosk_id
#### DELETE /api/kiosks/:kiosk_id
- **Auth**: JWT for all.

#### POST /api/kiosks/:kiosk_id/scan-rfid
- **Request**: `{ "RFID": string }`. Used at entry booth.

#### GET /api/kiosks/:kiosk_id/available-slots
- **Auth**: JWT.

#### POST /api/kiosks/:kiosk_id/manual-override
- **Request**: `{ "action", "payload"? }` (e.g. force_open_gate).

---

### Guidance

#### GET /api/guidance/lots/:lot_id/available-slots
- **Auth**: JWT. Query: `groupByZone` optional.

#### POST /api/guidance/lots/:lot_id/assign-slot
- **Purpose**: Atomically assign a slot (reserved_until); returns slot info.
- **Auth**: JWT.
- **Request**: `{ "preferred_slot_type"? }`

#### GET /api/guidance/lots/:lot_id/route
- **Auth**: JWT. Query: `slot_id` (required for route).

---

### Sessions

All session routes are **rate-limited** (per IP/client). Access: admin can access any session; kiosk/admin for entry/exit; session ownership checks for get/update/delete.

#### POST /api/sessions/entry
- **Purpose**: Unified entry: send RFID + lot_id + gate_id; server resolves guest vs member from RFID. Creates session, may open gate.
- **Auth**: JWT + role `admin` or `kiosk`.
- **Request**: `{ "RFID": string, "lot_id": string, "gate_id": string, "device_id"? }`
- **Response (201)**: `{ "message", "data": { "session_id", "status", "bill?", "slot_id?", ... } }`
- **Error**: 400 missing RFID/lot_id/gate_id; 404 lot not found; 400 gate not found in lot; 409 card/user already has active session or lot full; 503 gate control unavailable.

#### POST /api/sessions/guest-entry
- **Purpose**: Explicit guest entry (RFID must be guest card). Optional user_id.
- **Auth**: JWT + role `admin` or `kiosk`.
- **Request**: Same as entry.

#### POST /api/sessions
- **Purpose**: Create session (e.g. with user_id, RFID, lot_id).
- **Auth**: JWT.
- **Request**: `{ "lot_id", "RFID?", "user_id?" }`

#### GET /api/sessions
- **Auth**: JWT. Query: `page`, `limit`, `sort_by`, `sort_order` (allowed sort fields enforced).

#### GET /api/sessions/lookup-by-plate
- **Auth**: JWT. Query: `license_plate` (required). Returns array of matching sessions.

#### GET /api/sessions/lookup-by-rfid
- **Auth**: JWT. Query: `rfid` (required), `lot_id` optional. Returns array (empty if no ongoing session). 400 if RFID unknown.

#### GET /api/sessions/stale-unpaid
- **Auth**: JWT. Query: `threshold_minutes`, `page`, `limit`.

#### GET /api/sessions/:session_id
- **Auth**: JWT; must be admin or session owner (user_id/kiosk/lot).

#### GET /api/sessions/:session_id/estimate-bill
- **Purpose**: Pre-exit estimate. Query: `rate_per_hour`. Returns amount 0 if membership-covered.
- **Response (200)**: `{ "message", "data": { "amount", "currency", "duration_minutes", "covered_by_membership"? } }`

#### PUT /api/sessions/:session_id
- **Auth**: JWT. Body: e.g. license_plate, review (allowlist).

#### DELETE /api/sessions/:session_id
- **Auth**: JWT. 400 if session not complete.

#### POST /api/sessions/:session_id/attach-plate
- **Request**: `{ "license_plate", "anpr"? { "plate", "confidence" }, "media"? { "entry_image_url" }, "gate_id?", "device_id?" }`

#### POST /api/sessions/:session_id/update-plate
- **Request**: `{ "license_plate", "reason"? }`

#### POST /api/sessions/:session_id/calculate-bill
- **Request**: `{ "amount"? number, "rate_per_hour"? number }`. Precedence: config `BILL_PREFER_FIXED_WHEN_BOTH` (default true = use amount when both sent).

#### POST /api/sessions/:session_id/payment
- **Purpose**: Process payment (cash or gateway). Cash requires `payment_data.cash_drawer_confirmed: true`. Gateway returns `payment_url`; user completes payment; webhook marks bill paid.
- **Request**: `{ "method": "cash"|"qr", "payment_data": object, "idempotency_key"? }`
- **Response (200)**: For cash: `{ "data": { "session_id", "bill": { "status": "paid", "receipt": { "provider": "cash", "confirmed_via": "cash_drawer" } } } }`. For gateway: `{ "data": { "payment_url" } }`.
- **Error**: 400 no unpaid bill, invalid method, cash without cash_drawer_confirmed.

#### POST /api/sessions/:session_id/complete
- **Purpose**: Mark session complete (bill must be paid).
- **Auth**: JWT. 400 if bill not paid.

#### POST /api/sessions/:session_id/exit-override
- **Purpose**: Admin-only manual exit (e.g. barrier failure).
- **Auth**: JWT + admin.
- **Request**: `{ "reason", "admin_id?", "amount_paid"? }`

#### POST /api/sessions/:session_id/exit
- **Purpose**: Exit flow: for unpaid bill can accept payment inline (cash or payment_data); for membership-covered, no payment. Idempotency_key recommended.
- **Request**: `{ "rate_per_hour"? (if guest), "media"? { "exit_image_url" }, "payment_data"? (cash), "idempotency_key"? }`

---

### Config (admin only)

#### GET /api/config
- **Purpose**: Effective config with sensitive keys masked. Optional per-key `effects` (immediate | restart_required | auth_reconfirm_required).
- **Auth**: JWT + admin.
- **Response (200)**: `{ [key]: value | "••••", "effects"?: { [key]: "immediate"|"restart_required"|"auth_reconfirm_required" } }`

#### PATCH /api/config
- **Purpose**: Update config keys. Returns which keys require restart or auth reconfirm.
- **Auth**: JWT + admin.
- **Request**: `{ [configKey]: value }` (validated by schema).
- **Response (200)**: `{ "success": true, "applied": true, "requires_restart"?: string[], "requires_auth_reconfirm"?: string[] }`
- **Error**: 400 validation failed, `errors` array.

---

### Memberships

#### GET /api/memberships
#### GET /api/memberships/:id
#### POST /api/memberships
- **Request**: `{ "name", "stat": { "duration", "price" } }`
#### PUT /api/memberships/:id
#### DELETE /api/memberships/:id
- **Auth**: JWT for all.

---

### Non-memberships (rate cards)

#### GET /api/non-memberships
#### GET /api/non-memberships/:non_membership_id
#### POST /api/non-memberships
- **Request**: `{ "amount", "currency"? }`
#### PUT /api/non-memberships/:non_membership_id
#### DELETE /api/non-memberships/:non_membership_id
- **Auth**: JWT.

---

### Users

#### GET /users
- **Auth**: JWT.

#### POST /users
- **Auth**: JWT + admin.
- **Request**: `{ "user_name", "password", "profile": { "full_name", "phone", "email" }, "guest_type"? }`
- **Response (201)**: includes `user_id`.

#### GET /users/:uid
#### PUT /users/:uid
- **Auth**: JWT + admin for PUT. Body: profile updates (no membership_plan or rfid_cards here).
#### DELETE /users/:uid
- **Auth**: JWT + admin.

#### POST /users/:uid/grant-membership
- **Auth**: JWT + admin.
- **Request**: `{ "plan": "<Membership _id or membership_id>", "start_date"? (YYYY-MM-DD), "end_date"? }`

#### POST /users/:uid/assign-rfid
- **Auth**: JWT + admin.
- **Request**: `{ "rfid": string }`. Uniqueness enforced.

---

### System log (admin only)

Base path: **/SystemLog**. All require JWT + admin.

#### POST /SystemLog/createSystemLog
- **Request**: `{ "admin_id", "ip?", "action": { "type", "target", "oldValue?", "newValue?" } }`

#### GET /SystemLog/getAllSystemLog
#### GET /SystemLog/getSystemLog/:id
#### PUT /SystemLog/updateSystemLog
- **Request**: `{ "_id", "action"? }`
#### DELETE /SystemLog/deleteSystemLog
- **Request body**: `{ "_id" }` (some implementations use body for ID).

---

### Payments (mixed auth)

#### GET /api/payments/sepay/checkout-submit.js
- **Purpose**: Script for checkout form auto-submit (CSP-safe). No auth.
- **Response**: JavaScript.

#### GET /api/payments/sepay/checkout/:session_id
- **Purpose**: Redirect to gateway. Query: `returnUrl`, `notifyUrl`, `method` (e.g. card), `amount`. Returns HTML form that POSTs to SePay.
- **Auth**: None. 404 session not found; 400 invalid amount; 503 gateway not configured.

#### POST /api/payments/webhook
- **Purpose**: SePay webhook (called by gateway). No auth from frontend; backend verifies webhook secret.
- **Note**: Frontend does not call this; kiosk/frontend opens `payment_url` from session payment response; user completes payment; gateway calls webhook.

---

## Data Models / DTOs

- **Lot**: `lot_id`, `lotName`, `address`, `capacity`, `status` ('active'|'archived'), `zones` (array), `created_at`, etc.
- **Zone**: `zone_id` (or zoneID), `zoneName`, `floor`, `totalSpace`, `mapLayout` (row, column, layoutData, slots), `gates`.
- **Slot**: `slot_id` or `slotNumber`, `position`: { row, column }, `slot_type`, `status`, `isOccupied`, `reserved_until` (if assigned).
- **Session**: `session_id`, `user_id`, `lot_id`, `RFID`, `license_plate`, `status` ('ongoing'|'complete'), `start_time`, `end_time`, `bill`: { amount, status ('unpaid'|'paid'), receipt? }, `membership_covered_at_entry`, media, etc.
- **Pagination**: List responses use `data` (array), `pagination`: { `current_page`, `total_pages`, `total_items`, `items_per_page` }. Query: `page` (1-based), `limit` (capped by server).

```typescript
// Example: session list item
interface SessionListItem {
  session_id: string;
  user_id?: string;
  lot_id: string;
  status: 'ongoing' | 'complete';
  start_time: string; // ISO 8601
  license_plate?: string;
  bill?: { amount: number; status: 'unpaid' | 'paid'; receipt?: object };
}
```

---

## Enums & Constants

| Value | Meaning | Where |
|-------|---------|--------|
| `admin`, `kiosk` | JWT role | req.user.role |
| `active`, `archived` | Lot status | Lot.status |
| `ongoing`, `complete` | Session status | Session.status |
| `unpaid`, `paid` | Bill status | Session.bill.status |
| `entry`, `exit` | Kiosk type | Kiosk.kiosk_type |
| `cash`, `qr` (gateway) | Payment method | payment method |
| `immediate`, `restart_required`, `auth_reconfirm_required` | Config effect | GET /api/config effects |

---

## Validation Rules

- **slotNumber**: digits only, unique per zone.
- **zoneName**: optional; backend can auto-assign A, B, C by index. Display label for slot = zone character + slotNumber (e.g. A1, B12).
- **Session entry**: RFID, lot_id, gate_id required. gate_id must exist in lot.
- **Config PATCH**: Keys and types validated by schema; invalid keys return 400 with errors array.
- **Pagination**: `limit` capped (e.g. 100); `page` ≥ 1. Use query params `page`, `limit` on list endpoints.

---

## Business Logic & Edge Cases

- **Unified entry**: One endpoint `POST /api/sessions/entry`; server resolves guest vs member from RFID. Use same request for booth for every scan.
- **Guest card**: For guest-entry, RFID must be in GuestCard table; else 400. Default guest user from env if no user_id.
- **Duplicate entry**: 409 if card or user already has active session in same lot, or if lot is full.
- **Exit flow**: Membership-covered sessions can exit with no payment; guest sessions require payment (cash with cash_drawer_confirmed or gateway completion).
- **Idempotency**: Payment and exit support `idempotency_key`; reuse key for retries to avoid double charge.
- **Soft delete**: Lot delete archives (status archived); references (sessions, kiosks, devices) remain valid.
- **Config**: Sensitive keys (e.g. jwt_secret) masked as "••••" in GET. PATCH returns requires_restart / requires_auth_reconfirm for affected keys.
- **Rate limits**: Session endpoints and admin login are rate-limited; 429 possible.

---

## Integration Notes

- **Recommended flow (entry kiosk)**: Login admin once → obtain JWT → POST /api/sessions/entry with RFID + lot_id + gate_id → show result (session_id, slot, gate open).
- **Recommended flow (exit kiosk)**: Lookup by plate or RFID → GET session → estimate-bill (optional) → calculate-bill → payment (cash or redirect to payment_url) → complete.
- **Optimistic UI**: Avoid for payment and session complete; wait for 200. For list updates (e.g. slot status), consider Socket.IO subscription to `lot:<lot_id>` for `slot_occupancy` if real-time map is needed.
- **Caching**: No special cache headers documented; list endpoints are suitable for short-lived client cache; config and session state should not be over-cached.
- **Real-time**: Socket.IO room `lot:<lot_id>` emits `slot_occupancy` when occupancy is reported. Frontend should subscribe after selecting lot.

---

## Test Scenarios

1. **Happy path (guest entry)**: POST entry with guest RFID, lot_id, gate_id → 201, session_id, unpaid bill; attach-plate → calculate-bill → payment (cash with cash_drawer_confirmed) → complete.
2. **Happy path (member exit)**: POST entry with member RFID → POST exit with no payment → 200, bill amount 0, status complete.
3. **Validation error**: Entry without gate_id → 400. Payment cash without cash_drawer_confirmed → 400.
4. **Not found**: GET session with invalid session_id → 404. Lookup-by-rfid with unknown RFID → 400.
5. **Permission denied**: Non-admin calling exit-override → 403. Non-admin PATCH /api/config → 403.
6. **Conflict**: Entry with same RFID already in lot → 409; response may include existing_session_id.
7. **Rate limit**: Many session requests → 429.

---

## Open Questions / TODOs

- None. For slot display convention (zone letter + slot number), see `docs/ai/implementation/frontend-slot-zone-display.md`.
