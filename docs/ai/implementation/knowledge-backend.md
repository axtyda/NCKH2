# Knowledge: Backend Entry Point

## Overview

The **backend** is a Node.js (Express 5) API server for a **parking lot management system**. It provides REST APIs for lots, zones, slots, occupancy, sessions, memberships, devices, kiosks, guidance, layout templates, users, admins, and system logs. It also runs a **Socket.IO** server for real-time updates (slot occupancy, device status, kiosk override, MQTT messages) and optional **MQTT** integration for IoT events (device status, slot occupancy, gates, lights, ANPR).

- **Language / runtime:** JavaScript (Node.js)
- **Framework:** Express 5.x
- **Database:** MongoDB via Mongoose 8.x
- **Entry file:** `server.js` (started via `npm start` → nodemon)
- **Behavior:** HTTP server + WebSocket server on same port; optional MQTT client when `MQTT_ENABLED=true`.

---

## Implementation Details

### Startup and Middleware

1. **Environment:** `dotenv` loads `.env`; key vars include:
   - Core: `PORT`, `MONGODB_URI`, `JWT_SECRET`
   - Pagination: `PAGINATION_MAX_LIMIT` (optional, default 100)
   - Sessions & billing: `DEFAULT_GUEST_USER_ID`, `RATE_PER_HOUR`, `ANPR_CONFIDENCE_THRESHOLD`, `MAX_MEMBERSHIP_COVERED_HOURS`
   - Session rate limiting: `SESSION_RATE_LIMIT_WINDOW_MS`, `SESSION_RATE_LIMIT_MAX`
   - MQTT: `MQTT_ENABLED`, `MQTT_BROKER_URL`, `GATE_OPEN_DURATION_MS` (default 5000; used when session entry publishes gate-open to MQTT)
2. **DB:** `connectDB()` from `mongodb.js` connects to MongoDB; on failure it logs and `process.exit(1)`.
3. **HTTP:** `express()` app uses `helmet()` (CSP with form-action for SePay), `cors()` (explicit origins via CORS_ORIGINS/FRONTEND_URL), `express.json()`. Routes are mounted (see route table below).
4. **Server:** `http.createServer(app)`; Socket.IO is attached via `attachSocket(server)`. `io` is stored as `app.set("io", io)` so controllers can emit (e.g. `req.app.get("io")`).
5. **MQTT:** `mqttService.setIo(io)` then `mqttService.connect()`. If not enabled, it only logs and does not connect.

### Route Mount Points

| Mount path | Router / purpose |
|------------|------------------|
| `/` | Health: `GET` → `{ status: "ok" }` |
| `/SystemLog` | System log CRUD |
| `/api/memberships` | Membership CRUD |
| `/api/non-memberships` | Non-membership CRUD |
| `/users` | User CRUD (UID-based) |
| `/api/admins` | Admin auth/CRUD |
| `/api/lots` | Lot CRUD |
| `/api/lots/:lot_id/zones` | Zones, slots, occupancy (nested) |
| `/api/layout-templates` | Layout templates |
| `/api/devices` | Devices |
| `/api/kiosks` | Kiosks |
| `/api/guidance` | Guidance |
| `/api/sessions` | Sessions |
| `/api/payments` | SePay checkout redirect, checkout-submit.js, webhook |
| `/api/config` | Config (e.g. session_completion_mode) |

### Core Patterns

- **Lots → Zones → Slots:** Stored in a single **Lot** document; zones are `lot.zones[]`, slots live in `zone.mapLayout.slots[]`. Controllers use `lib/lotHelpers.js` to resolve `lot_id` / `zone_id` / `slot_id` and to normalize `zone_id` / `slot_id` (handling both string IDs and legacy `zoneID`/`slotID` ObjectIds). **Standalone slot creation:** `POST /api/lots/:lot_id/zones/:zone_id/slots` (admin only, via `requireAdmin`) creates a single slot in an existing zone with grid position and capacity checks; see ZoneController and `docs/ai/implementation/knowledge-lot-zone-slots.md`.
- **Controllers:** Async route handlers; try/catch; `res.status(...).json({ message, data?, error?, pagination? })`. 404 when entity not found; 500 on server errors; 400 for validation.
- **Real-time:** Controllers that change occupancy or need to push updates get `io` via `req.app.get("io")` and emit (e.g. `slot_occupancy`). MQTT handler also emits `mqtt_message` and `slot_occupancy` and writes to DB (Device, DeviceTelemetry, SlotOccupancyHistory).
- **Devices:** The Device model includes `role` (sensor, light, ventilation, gate_controller, generic) and `target` (lot/zone/slot/gate). Light and ventilation devices are typically scoped per zone. **Session entry:** When creating a session, `gate_id` is required; the backend publishes `open_gate` to MQTT. If a gate has a paired gate_controller Device and MQTT is unavailable, entry returns 503. See `knowledge-iot-devices-mqtt.md`.
- **Pagination:** Used where applicable (e.g. lots, occupancy history) with `page`, `limit`, and optional `sort_by` / `sort_order` or `from` / `to` for time ranges.

### Error Handling and Security

- **Errors:** Centralized error middleware `middleware/errorHandler.js` handles thrown errors (including `ApiError` and Mongoose `ValidationError` / `CastError`) and logs via structured `lib/logger.js` (JSON with `timestamp`, `level`, `message`, `requestId`, etc.). Controllers still return 4xx/404/409 directly for expected business errors; unexpected errors should use `next(err)` to reach the handler.
- **Security:** Helmet for security headers; CSP form-action allows SePay checkout domains. CORS uses explicit origins (CORS_ORIGINS, FRONTEND_URL). Auth: JWT via `middleware/auth.js` (`authenticate`, `requireAdmin`, `authUnlessAdminLogin`); `POST /api/admins/login` is public and returns a JWT in `data.token`; all other routes require `Authorization: Bearer <token>`. `requireAdmin` used for: user create/update/delete, lot create/update/delete, device create/update/delete/pair, `POST /api/lots/:lot_id/zones/:zone_id/slots`, zone layout PATCH, SystemLog, `POST /api/sessions/:session_id/exit-override`, config. Server-side audit logging (`lib/auditLog.js`) records admin mutations to SystemLog. `JWT_SECRET` must be set in `.env`. Passwords hashed with bcrypt in Admin/User models.
- **Performance:** Pagination and indexes (e.g. on Lot `lot_id`, SlotOccupancyHistory `lot_id/slot_id/detected_at`), plus session rate limiting middleware on `/api/sessions` (see `middleware/rateLimitSession.js` using `SESSION_RATE_LIMIT_*`), help prevent abuse and large scans.

---

## Dependencies

### Depth 1 (direct from `server.js`)

- **Node built-ins:** `http`
- **npm:** `dotenv`, `express`, `cors`
- **Local:** `./mongodb` (connectDB), `./middleware/auth` (authenticate, authUnlessAdminLogin), `./routes/*`, `./services/socketService` (attachSocket), `./services/mqttService`

### Depth 2 (from routes and services)

- **Routes** → **Controllers:** e.g. `LotRoutes` → `LotController`; `zoneRoutes` → `ZoneController` + `occupancyRoutes` → `OccupancyController`
- **Controllers** → **Models / lib:** e.g. `LotController` → `Lot`; `ZoneController` → `Lot`, `lib/lotHelpers`; `OccupancyController` → `SlotOccupancyHistory`, `Lot`, `lotHelpers`
- **mqttService** → **Models:** `Device`, `DeviceTelemetry`, `SlotOccupancyHistory`, `Lot` (inside `handleMessage`)

### Depth 3 (from controllers and services)

- **lotHelpers** → `Lot` (model)
- **Models** → `mongoose` only (no further app modules)
- **OccupancyController** → `req.app.get("io")` for Socket.IO emit

### External / Out of Scope

- **External systems:** MongoDB server, MQTT broker (when enabled). Postman collections in `postman/` are for manual testing.
- **Scripts:** `scripts/seedAdmin.js` — one-time seed for first admin (connects via mongodb.js, uses Admin model; not part of HTTP server).
- **Generated code:** None.

### Dependency Diagram (simplified)

```
server.js
├── dotenv, express, cors, http
├── mongodb.js (connectDB)
├── middleware/auth.js (authenticate, authUnlessAdminLogin)
├── routes/* (membership, nonMembership, SystemLog, users, admins, Lot, zone, device, kiosk, guidance, layoutTemplate, Session)
│   └── controllers/* (LotController, ZoneController, OccupancyController, …)
│       └── models/* (Lot, SlotOccupancyHistory, …) + lib/lotHelpers
├── socketService (attachSocket) → socket.io
└── mqttService (setIo, connect) → mqtt, Device, DeviceTelemetry, SlotOccupancyHistory, Lot
```

---

## Visual Diagrams

### High-level request and real-time flow

```mermaid
flowchart LR
  subgraph Clients
    REST[HTTP Client]
    WS[Socket.IO Client]
  end
  subgraph Backend
    Express[Express App]
    Routes[Routes]
    Ctrl[Controllers]
    Models[(MongoDB)]
    IO[Socket.IO]
    MQTT[MQTT Service]
  end
  REST --> Express --> Routes --> Ctrl --> Models
  Ctrl --> IO
  WS <--> IO
  MQTT --> IO
  MQTT --> Models
  MQTT_Broker[MQTT Broker] --> MQTT
```

### Lot / Zone / Slot hierarchy and occupancy

```mermaid
flowchart TB
  Lot[Lot Document]
  Zone[Zone embedded]
  Map[mapLayout]
  Slot[Slot embedded]
  Hist[SlotOccupancyHistory]
  Lot --> Zone
  Zone --> Map
  Map --> Slot
  API[POST occupancy] --> Ctrl[OccupancyController]
  Ctrl --> resolve[lotHelpers.resolveLotZoneSlot]
  resolve --> Lot
  Ctrl --> Hist
  Ctrl --> Lot
  Ctrl --> IO[io.emit slot_occupancy]
  MQTT[MQTT slots/+/occupancy] --> MQTT_H[handleMessage]
  MQTT_H --> Hist
  MQTT_H --> IO
```

### Route nesting (lots/zones/slots/occupancy)

```mermaid
flowchart TD
  A["/api/lots"] --> LotRoutes[LotRoutes]
  B["/api/lots/:lot_id/zones"] --> ZoneRoutes[zoneRoutes]
  ZoneRoutes --> getZones[getZones]
  ZoneRoutes --> createZone[createZone]
  ZoneRoutes --> getSlots[getSlots]
  ZoneRoutes --> createSlot[createSlotStandalone]
  ZoneRoutes --> updateSlot[updateSlot]
  ZoneRoutes --> occupancyRoutes[occupancyRoutes]
  occupancyRoutes --> reportOccupancy[reportOccupancy]
  occupancyRoutes --> getOccupancyHistory[getOccupancyHistory]
```

---

## Additional Insights

- **Admin password on update:** Admin update uses findOne → whitelist fields (`profile`, `user_name`, `password`) → `save()` so the model’s `pre('save')` bcrypt hook runs; response strips `password`. See `adminController.updateAdmin` and find-bugs audit remediation (Finding #1).
- **First admin / seed script:** Because `POST /api/admins` (create admin) is protected by JWT, the first admin must be created outside the API. Run `node scripts/seedAdmin.js` from the backend folder (uses `Admin` model so password is hashed). Default: `user_name` `admin`, `password` `admin123`. Override via env: `SEED_ADMIN_USER`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_EMAIL`, etc. Script is idempotent (skips if admin with same `user_name` exists).
- **Dual slot identity:** Zones/slots support both string IDs (`zone_id`, `slot_id`) and legacy ObjectIds (`zoneID`, `slotID`). `lotHelpers.effectiveZoneId` / `effectiveSlotId` and resolution helpers hide this for API consistency.
- **Slot types:** Used in wayfinding/assignment: `regular`, `compact`, `electric`, `disabled`, `VIP`, `motorcycle` (in Lot model and ZoneController).
- **Session and capacity:** Lot has `ongoing_count` for capacity; session lifecycle (create/complete) is expected to increment/decrement it (see Session model and SessionController for details).
- **MQTT topics:** Prefix `parking/`; subtopics `devices/+/status`, `slots/+/occupancy`, `gates/+/control`, `lights/+/command`, `anpr/+/plate`. Handlers persist device status/telemetry and slot occupancy and broadcast via Socket.IO.
- **Improvements / risks:** CORS and Helmet implemented; SePay webhook verifies X-Secret-Key. Ensure all routes that modify data use auth middleware where required; add integration tests for critical paths (e.g. occupancy → slot update → WebSocket emit and full session lifecycle); monitor effectiveness of session rate limiting and adjust `SESSION_RATE_LIMIT_*` as needed; periodically run `node scripts/checkSessionLotDrift.js` (uses `SESSION_STUCK_THRESHOLD_HOURS`) to detect lot/session drift and very long-running sessions.

---

## Metadata

| Field | Value |
|-------|--------|
| **Analysis date** | 2026-02-24 (updated for standalone slot creation) |
| **Entry point** | `backend/` (root of backend app) |
| **Primary file** | `backend/server.js` |
| **Depth** | 3 (server → routes/controllers/services → models/lib) |
| **Files touched** | server.js, mongodb.js, package.json, services/socketService.js, services/mqttService.js, routes/* (multiple), controllers/LotController.js, ZoneController.js, OccupancyController.js, models/Lot.js, SlotOccupancyHistory.js, lib/lotHelpers.js |

---

## Next Steps

- **Deeper dives:** Session lifecycle and billing (SessionController, Session model); admin/user auth middleware and JWT usage; Device/Kiosk/Guidance APIs and how they use `io`.
- **Commit:** Add and commit `docs/ai/implementation/knowledge-backend.md` to the repo.
