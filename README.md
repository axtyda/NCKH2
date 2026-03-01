# Parking Lot Management System

Backend API for a parking lot management system with lots, zones, slots, sessions, memberships, IoT devices, kiosks, and real-time occupancy.

## Prerequisites

- **Node.js** 18+ (LTS recommended)
- **MongoDB** 5.0+ (6+ recommended; local or Atlas). TTL indexes (optional) require 5.0+.
- **npm** or **yarn**

Optional (for real-time IoT):

- **MQTT broker** (e.g. [Mosquitto](https://mosquitto.org/) on `localhost:1883`)

## Quick Start

### 1. Clone and install

```bash
git clone <repository-url>
cd NCKH2/backend
npm install
```

### 2. Environment variables

Copy the example env file and edit it with your values. **Do not commit `.env`.**

```bash
cd backend
cp .env.example .env
# Edit .env and set at least the required variables below.
```

| Variable | Required | Description |
|----------|----------|-------------|
| `MONGODB_URI` | Yes | MongoDB connection string (e.g. `mongodb://localhost:27017/NCKH`) |
| `JWT_SECRET` | Yes | Secret for signing JWTs (use a long, random value in production) |
| `DEFAULT_GUEST_USER_ID` | Yes | User ID of the guest user used for guest RFID entries (create via seed script first) |
| `PORT` | No | HTTP port (default `3000`) |
| `NODE_ENV` | No | `development`, `production`, or `test` (default `development`) |
| `MQTT_ENABLED` | No | Set `true` to enable MQTT (device/slot updates); requires `MQTT_BROKER_URL` |
| `MQTT_BROKER_URL` | No | MQTT broker URL (e.g. `mqtt://localhost:1883`) when MQTT is enabled |
| `SLOT_OCCUPANCY_HISTORY_TTL_DAYS` | No | Days after which occupancy history is auto-deleted (default `90`; min 1; MongoDB 5.0+) |
| `DEVICE_TELEMETRY_SAMPLE_INTERVAL_MS` | No | Max one telemetry insert per device per interval in ms (default `60000`; min 1000) |

All other variables are documented in `backend/.env.example` (billing, CORS, rate limits, SePay, seed scripts, etc.).

### 3. MongoDB

Ensure MongoDB is running and reachable at `MONGODB_URI`.

- **Local:** start MongoDB service or run `mongod`.
- **Atlas:** use your connection string (include credentials if required).

### 4. Seed data (one-time)

All API routes except health and login require a valid JWT. Create the first admin and optionally demo data from the **backend** folder:

```bash
cd backend
node scripts/seedAdmin.js
```

This creates an admin with **user_name** `admin` and **password** `admin123` (override via `SEED_ADMIN_USER`, `SEED_ADMIN_PASSWORD`, etc. in `.env`). Then use **POST** `http://localhost:3000/api/admins/login` with that username/password to get a token; send it as `Authorization: Bearer <token>` on other requests.

Optional — create demo users, RFID, guest card, and a sample lot with zones/slots:

```bash
node scripts/seedDemoData.js
```

Ensure `DEFAULT_GUEST_USER_ID` in `.env` matches the guest user created by the demo seed (or create the guest user manually and set this to its `user_id`).

### 5. Optional: TTL index for occupancy history

If you want automatic expiry of old occupancy records (recommended for production), run the migration once. Requires MongoDB 5.0+ and `SLOT_OCCUPANCY_HISTORY_TTL_DAYS` in `.env` (default 90 days):

```bash
cd backend
node scripts/addOccupancyTTLIndex.js
```

On large collections, run during low traffic. See script header for changing TTL later.

### 6. Run the server

```bash
cd backend
npm start
```

The API will be available at `http://localhost:3000` (or your `PORT`).

- Health: `GET http://localhost:3000/` → `{ "status": "ok" }`
- WebSocket: same host, path `/socket.io` (for dashboard/kiosk clients).

## Frontend (Electron + React)

A desktop app shell lives in **`frontend/`**. It uses Electron and React (Vite) and connects to the backend API.

- **Install & run:** See [frontend/README.md](frontend/README.md) for install, `npm start`, and setting the API base URL (`VITE_API_URL`).
- **API reference:** [docs/ai/implementation/api-handoff.md](docs/ai/implementation/api-handoff.md) — auth, endpoints, CORS.
- **Design system:** [docs/ai/design/frontend-design-system.md](docs/ai/design/frontend-design-system.md) — typography, grid, colors. **All frontend UIs must follow this.**

## Project structure (backend)

```
backend/
├── server.js           # Entry point, routes, Socket.io, MQTT
├── mongodb.js          # MongoDB connection
├── .env                # Local config (not committed)
├── package.json
├── middleware/         # Auth (JWT verification)
├── models/             # Mongoose schemas
├── controllers/        # Request handlers
├── routes/             # Express routers
├── scripts/            # One-off scripts (e.g. seedAdmin.js)
├── lib/                # Helpers (e.g. lotHelpers)
├── services/           # MQTT, Socket.io
└── postman/            # Postman collection & environment
```

## API overview

| Area | Base path | Description |
|------|-----------|-------------|
| Health | `GET /` | Health check |
| Lots | `/api/lots` | Parking facility CRUD |
| Zones | `/api/lots/:lot_id/zones` | Zones and slots per lot |
| Occupancy | `.../zones/:zone_id/slots/:slot_id/occupancy` | Report / get slot occupancy |
| Devices | `/api/devices` | IoT devices CRUD, control, status, telemetry |
| Kiosks | `/api/kiosks` | Kiosk registration, scan-rfid, available-slots, manual-override |
| Guidance | `/api/guidance` | Available slots, assign-slot, route |
| Layout templates | `/api/layout-templates` | Layout templates for zones |
| Sessions | `/api/sessions` | Parking sessions (entry, plate, bill, payment, complete) |
| Memberships | `/api/memberships` | Membership plans |
| Non-memberships | `/api/non-memberships` | Rate cards (e.g. hourly) |
| Users | `/users` | Users (drivers, members) |
| Admins | `/api/admins` | Admin CRUD and login (JWT; create first admin via `node scripts/seedAdmin.js`) |
| System log | `/SystemLog/*` | Audit logs |

## Postman tests

1. **Import** in Postman:
   - **Collection:** `backend/postman/Parking-Lot-API.postman_collection.json`
   - **Environment:** `backend/postman/Parking-Lot-Local.postman_environment.json`
2. **Select** the **Parking-Lot-Local** environment (so `{{base_url}}` and other variables are set).
3. **Run** the collection (Collection Runner) to run all requests in order. Test scripts assert status codes and save IDs (`lot_id`, `zone_id`, `slot_id`, `device_id`, `kiosk_id`, `session_id`, `user_id`, etc.) for dependent requests.

**Recommended order:** Run the full collection as-is. Early requests (Health → Lots → Zones → Create zone with slot) populate variables used by later ones (Occupancy, Kiosks, Sessions). For **Create session** and **Guest entry** to succeed, ensure a user exists (the **Users → Create user** request runs in the collection) and, for guests, `DEFAULT_GUEST_USER_ID` in `.env` points to a valid guest user.

## Optional: MQTT

To enable MQTT (device status, slot occupancy from sensors):

1. Install and run an MQTT broker (e.g. Mosquitto) on port 1883.
2. In `.env` set:
   - `MQTT_ENABLED=true`
   - `MQTT_BROKER_URL=mqtt://localhost:1883`
3. Restart the backend. It will subscribe to:
   - `parking/devices/+/status`
   - `parking/slots/+/occupancy`
   - and related topics.

Publish occupancy example:

```bash
mosquitto_pub -t "parking/slots/S1/occupancy" -m '{"lot_id":"LOT1","zone_id":"Z1","status":"occupied","detector_id":"sensor_01","detection_confidence":0.95}'
```

## Optional: WebSocket (Socket.io)

Clients connect to the same server (e.g. `http://localhost:3000`) with Socket.io (path `/socket.io`). Events emitted by the server include:

- `slot_occupancy` – slot status changes (emitted only to the **lot room**; see below)
- `device_control` – device commands
- `kiosk_override` – manual overrides
- `mqtt_message` – raw MQTT messages when MQTT is enabled

To receive `slot_occupancy`, clients must join the lot room after connecting:

- `socket.emit('subscribe_lot', lot_id)` – join room `lot:{lot_id}`; only then will the client receive `slot_occupancy` for that lot.
- `socket.emit('subscribe_kiosk', kiosk_id)` – join room `kiosk:{kiosk_id}`.

Clients that never call `subscribe_lot` will not receive any slot occupancy updates.

## Running tests

From the **backend** folder:

```bash
cd backend
npm test
```

Run only integration tests (serial, uses MongoDB):

```bash
npm run test:integration
```

Use a separate test database (e.g. set `MONGODB_URI_TEST=mongodb://localhost:27017/NCKH_test` in `.env`) so test runs do not affect development data.

## License

ISC
