# Parking Lot Management System

Backend API for a parking lot management system with lots, zones, slots, sessions, memberships, IoT devices, kiosks, and real-time occupancy.

## Prerequisites

- **Node.js** 18+ (LTS recommended)
- **MongoDB** 6+ (local or Atlas)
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

Create `backend/.env` (or copy from `.env.example` if provided):

```env
# Required
MONGODB_URI=mongodb://localhost:27017/NCKH

# Required for guest RFID entries (create a guest user and set its user_id here)
DEFAULT_GUEST_USER_ID=G0000000000

# Required for JWT auth (admin login). Use a long, random secret in production.
JWT_SECRET=your-secret-key-here

# Optional: server port (default 3000)
PORT=3000

# Optional: max items per page for list endpoints (lots, sessions, system logs). Default 100.
# PAGINATION_MAX_LIMIT=100

# Optional: MQTT for real-time device/slot updates
# MQTT_ENABLED=true
# MQTT_BROKER_URL=mqtt://localhost:1883

# Optional: billing
# RATE_PER_HOUR=10000
# ANPR_CONFIDENCE_THRESHOLD=0.8
# MAX_MEMBERSHIP_COVERED_HOURS=0   # 0 or unset = unlimited; >0 caps membership-covered duration in hours

# Optional: session rate limiting (per IP on /api/sessions)
# SESSION_RATE_LIMIT_WINDOW_MS=60000  # 1 minute
# SESSION_RATE_LIMIT_MAX=60           # max requests per window per IP

# Optional: anomaly detection script thresholds
# SESSION_STUCK_THRESHOLD_HOURS=24
```

### 3. MongoDB

Ensure MongoDB is running and reachable at `MONGODB_URI`.

- **Local:** start MongoDB service or run `mongod`.
- **Atlas:** use your connection string (include credentials if required).

### 4. Create the first admin (one-time)

All API routes except health and login require a valid JWT. To create the first admin account, run the seed script from the **backend** folder:

```bash
cd backend
node scripts/seedAdmin.js
```

This creates an admin with **user_name** `admin` and **password** `admin123` (change these in the script or via env vars `SEED_ADMIN_USER`, `SEED_ADMIN_PASSWORD`, etc.). Then use **POST** `http://localhost:3000/api/admins/login` with that username/password to get a token; send it as `Authorization: Bearer <token>` on other requests.

### 5. Run the server

```bash
cd backend
npm start
```

The API will be available at `http://localhost:3000` (or your `PORT`).

- Health: `GET http://localhost:3000/` → `{ "status": "ok" }`
- WebSocket: same host, path `/socket.io` (e.g. for dashboard/kiosk clients).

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

Clients can connect to the same server (e.g. `http://localhost:3000`) with Socket.io. Events emitted by the server include:

- `slot_occupancy` – slot status changes
- `device_control` – device commands
- `kiosk_override` – manual overrides
- `mqtt_message` – raw MQTT messages when MQTT is enabled

Clients can join rooms: `subscribe_lot` (lot_id), `subscribe_kiosk` (kiosk_id).

## License

ISC
