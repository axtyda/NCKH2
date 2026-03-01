## Overview

This document explains how **IoT devices integrate with the parking system backend** using **MQTT** and **WebSockets (Socket.io)**.  
It focuses on:
- **How devices connect** and which topics they use
- **What manages devices** in the backend
- **Which functions control devices**
- **How MQTT events stay in sync** with the rest of the system
- **Testing strategies with real devices**
- **Example IoT device-side code patterns**

Primary entry points:
- `backend/services/mqttService.js`
- `backend/controllers/DeviceController.js`
- `backend/models/Device.js`
- `backend/services/socketService.js`
- `backend/server.js`

---

## Implementation Details

### 1. How IoT devices connect (MQTT)

Backend-side MQTT integration is handled by `mqttService.js`:

- **Connection enablement**:
  - Controlled by env vars:
    - `MQTT_ENABLED=true`
    - `MQTT_BROKER_URL` (e.g. `mqtt://localhost:1883`)
  - If `MQTT_ENABLED` is not `"true"`, the service logs a message and **does not connect**.

- **Scalability (Phase 1) config** (see `docs/ai/planning/feature-scalability-medium-term-phase1.md`):
  - `SLOT_OCCUPANCY_HISTORY_TTL_DAYS` — TTL for `SlotOccupancyHistory` documents (default 90). MongoDB auto-expires older records.
  - `DEVICE_TELEMETRY_SAMPLE_INTERVAL_MS` — Max one `DeviceTelemetry` insert per device per interval (default 60000 = 1 min). Reduces write volume; `Device.mqtt.last_seen_at` still updates on every message.

- **Broker connection**:
  - Uses `mqtt.connect(brokerUrl, { reconnectPeriod: 5000, connectTimeout: 10000 })`.
  - Handles standard events:
    - `connect` → logs and calls `subscribeAll()`
    - `error`, `close`, `reconnect` → logs diagnostic messages

- **Topic naming convention** (all prefixed with `parking/`):
  - `parking/devices/{device_id}/status` → device health & telemetry
  - `parking/slots/{slot_id}/occupancy` → real-time slot status
  - `parking/gates/{gate_id}/control` → barrier commands (gate_controller role)
  - `parking/lights/{zone_id}/command` → lighting commands (light role, per zone)
  - `parking/ventilation/{zone_id}/command` → ventilation/fan commands (ventilation role, per zone; add to `subscribeAll` when implemented)
  - `parking/anpr/{camera_id}/plate` → license plate events

- **Subscriptions**:
  - On connect, `subscribeAll()` subscribes to:
    - `parking/devices/+/status`
    - `parking/slots/+/occupancy`
    - `parking/gates/+/control`
    - `parking/lights/+/command`
    - `parking/anpr/+/plate`

- **Message handling**:
  - Incoming payload is parsed as JSON if possible; otherwise kept as string.
  - All messages are forwarded to `handleMessage(topic, data)`.

### 2. What manages devices in the backend

Device management is centered around:

- **Model**: `Device` (`backend/models/Device.js`)
  - Fields:
    - `device_id`: unique identifier (e.g. `DIDabc123`)
    - `name`: human-readable name
    - `role`: logical device type — enum `["sensor", "light", "ventilation", "gate_controller", "generic"]` (default `"generic"`). Use to distinguish:
      - `sensor`: occupancy sensor, ANPR camera, etc. (typically `target.kind = "slot"` or `"zone"`)
      - `light`: lighting controller (typically per zone → `target.kind = "zone"`)
      - `ventilation`: ventilation/fan controller (typically per zone → `target.kind = "zone"`)
      - `gate_controller`: gate/barrier controller (`target.kind = "gate"`)
      - `generic`: catch-all for other device types
    - `status.type`: `"active" | "inactive" | "maintenance" | "error"`
    - `target`: which logical entity the device is attached to:
      - `kind`: `"lot" | "zone" | "slot" | "gate"`
      - `lot_id`, `zone_id`, `gate_id`, `slot_id`: business IDs, not ObjectIds
    - `output`: last output buffer and metadata
    - `latest_output`: shadow copy of latest `output` (kept in sync via pre-save hook)
    - `mqtt`: config & last-seen data:
      - `broker_ip`, `topic`, `event_type`, `last_message`, `last_seen_at`
    - `config`: arbitrary per-device configuration (JSON-like)

- **Controller**: `DeviceController` (`backend/controllers/DeviceController.js`)
  - Handles REST API endpoints:
    - `POST /api/devices` → `createDevice` (accepts `role` in body)
    - `GET /api/devices` → `getAllDevices` (query: `status`, `kind`, `lot_id`, `zone_id`; `role` filter may be added later)
    - `GET /api/devices/:device_id` → `getDeviceById`
    - `PUT /api/devices/:device_id` → `updateDevice`
    - `DELETE /api/devices/:device_id` → `deleteDevice`
    - `POST /api/devices/:device_id/pair` → `pairDeviceToTarget` (pair a physical device to an existing lot/zone/slot)
    - `POST /api/devices/:device_id/control` → `controlDevice`
    - `GET /api/devices/:device_id/status` → `getDeviceStatus`
    - `POST /api/devices/:device_id/telemetry` → `reportTelemetry`

- **Server wiring**: `backend/server.js`
  - Mounts `deviceRoutes` under `"/api/devices"` (protected by `authenticate` middleware).
  - Attaches Socket.io via `attachSocket(server)` and saves instance as `app.set("io", io)`.
  - Connects MQTT and passes `io` into `mqttService` for real-time fan-out via WebSockets.

### 3. Functions to control IoT devices

**Primary control function**: `controlDevice` in `DeviceController`:

- **Endpoint**: `POST /api/devices/:device_id/control`
- **Request body**:
  - `command`: string, e.g. `"open_gate"`, `"close_gate"`, `"turn_on"`, `"turn_off"`, `"calibrate"`.
  - `params`: object with extra data (e.g. speed, duration, brightness).
- **Behavior**:
  - Looks up the device by `device_id`.
  - Persists a control payload into `device.output`:
    - `{ command, params, at: new Date() }`
    - Encoded into `output.raw` as a JSON buffer.
    - `output.at` set to the same timestamp.
    - Pre-save hook ensures `latest_output` mirrors `output`.
  - Emits a Socket.io event:
    - Event: `"device_control"`
    - Payload: `{ device_id, command, params, at }`

> Note: The current implementation **does not yet publish control commands via MQTT**.  
> It records the command in MongoDB and broadcasts over WebSockets. An enhancement would be to call `mqttService.publish()` inside `controlDevice` to push commands to MQTT topics (see "Next Steps").

### 3.1 Device creation and pairing semantics

- **`POST /api/devices` (`createDevice`)**
  - If `target.kind === "slot"` is provided, the controller validates that `lot_id`, `zone_id`, and `slot_id` resolve to an existing slot via `resolveLotZoneSlot`. If not, it returns 400 and does **not** create the device.
  - `device_id` is auto-generated when missing. The unique index on `device_id` ensures atomic creation: if a duplicate `device_id` is detected on save, the API returns 409 `"Device already exists"` and nothing new is created.

- **`POST /api/devices/:device_id/pair` (`pairDeviceToTarget`)**
  - Used by operator/admin tools to **pair a physical IoT device** (identified by `device_id`, e.g. from a scan) to an existing target:
    - Body includes `kind` (e.g. `"slot"`, `"zone"`, `"gate"`) and the corresponding IDs (`lot_id`, `zone_id`, `slot_id`, `gate_id`).
    - Optional `role`: set to `"light"`, `"ventilation"`, `"gate_controller"`, etc., for typed devices. For light/ventilation, use `target.kind = "zone"` with `zone_id`.
  - The controller:
    - Validates that the specified lot/zone/slot exist (via `resolveLotZoneSlot` for slot targets).
    - Upserts the `Device` by `device_id` and sets its `target` (and optionally `name`, `status`, `mqtt`, `config`). Set `role` via the pair body or a follow-up `PUT /api/devices/:device_id` for typed devices (e.g. light, ventilation).
  - This flow matches a real-world “scan device → choose target → pair” workflow and ensures devices cannot be paired to non-existent targets.

### 3.2 Testing in Postman

When testing with Postman (no physical scanner):

- **Simulate scanning**: Set `device_id` to any string you choose (e.g. `my-sensor-001`, `detector-iot-1`). In production this value comes from a barcode/QR scan or the device firmware.
- **No create-first required**: The pair endpoint upserts; you can call `POST /api/devices/:device_id/pair` directly without creating the device beforehand. If the device does not exist, it will be created.
- **Environment**: In Parking-Lot-Local, set `device_id` manually, or use the value in the URL path (e.g. `/api/devices/my-sensor-001/pair`).
- **Body**: For slot pairing, send `{ "kind": "slot", "lot_id": "...", "zone_id": "...", "slot_id": "..." }`. Ensure the lot, zone, and slot exist (e.g. from seed data or prior API calls).

See `backend/postman/README.md` for the Device pairing section and collection variables.

### 4. How MQTT stays in sync with the system

MQTT messages are bridged into the system through `mqttService.handleMessage`:

- **Common behavior**:
  - Parses topic into: `resource` and `id` (e.g. `devices`, `slots`).
  - Emits a generic Socket.io event:
    - Event: `"mqtt_message"`
    - Payload: `{ topic, resource, id, data }`

#### 4.1 Device status updates

Topic: `parking/devices/{device_id}/status`

- Expected payload:
  - Can be a JSON object; when `data.metrics` exists, it is treated as telemetry.
- Backend processing:
  - Updates the `Device` document:
    - `mqtt.last_message` ← JSON stringified data
    - `mqtt.last_seen_at` ← current timestamp
  - Optionally persists detailed telemetry into `DeviceTelemetry`:
    - `device_id`
    - `timestamp`
    - `metrics` (arbitrary blob from the device)

Effectively, **each MQTT message from a device becomes both a "last seen" heartbeat and optional metrics record**.

#### 4.2 Slot occupancy updates

Topic: `parking/slots/{slot_id}/occupancy`

IoT devices (e.g. detector-iot-1 paired with Slot 1) detect vehicle presence and publish to this topic. The MQTT handler delegates to `occupancyService` (same logic as REST `POST .../occupancy` API).

- Expected payload shape (object):
  - `lot_id`, `zone_id` (required)
  - `session_id` (optional)
  - `status`: `"occupied"` or `"vacant"`
  - `detector_id` / `sensor_id`
  - `detection_confidence`

- Backend processing (via `occupancyService`):
  - Creates `SlotOccupancyHistory` record.
  - Updates Lot embedded slot: `isOccupied`, `status` (`available`/`unavailable`).
  - Emits Socket.io event `"slot_occupancy"` to update dashboards.

#### 4.3 Other topics (gates, lights, ANPR)

Topics:
- `parking/gates/{gate_id}/control` — gate controllers

**Session entry → gate open:** When a session is created via `POST /api/sessions/entry` (or guest-entry), the backend publishes `{ command: "open_gate", params: { duration_ms } }` to `parking/gates/{gate_id}/control`. If a **gate_controller** Device is paired to that gate and MQTT is unavailable, the entry request returns **503** with `GATE_CONTROL_UNAVAILABLE` to avoid "scanned but gate won't open." Lots without automatic gates (no Device targeting the gate) proceed normally.
- `parking/lights/{zone_id}/command` — lighting (per zone)
- `parking/ventilation/{zone_id}/command` — ventilation/fans (per zone; add to `subscribeAll` when implemented)
- `parking/anpr/{camera_id}/plate` — license plate events

Current behavior:
- They are **forwarded to clients via Socket.io** as `"mqtt_message"`.
- Further domain-specific logic can be implemented later (e.g. gate history, plate recognition workflows).

### 5. WebSocket layer (how dashboards/kiosks see IoT events)

`socketService.attachSocket(server)`:

- Creates a Socket.io server with CORS allowed from any origin and path `/socket.io`.
- On connection/disconnection, logs the client’s `socket.id`.
- Supports room subscription:
  - `subscribe_lot(lot_id)` → joins room `lot:{lot_id}`
  - `subscribe_kiosk(kiosk_id)` → joins room `kiosk:{kiosk_id}`

**Clients must call `subscribe_lot(lot_id)` to receive `slot_occupancy`.**  
`slot_occupancy` is emitted only to the room `lot:{lot_id}` (not globally). If a client never emits `subscribe_lot`, it will not receive any slot occupancy updates.

Socket.io usage:
- `slot_occupancy` — emitted to `io.to('lot:' + lot_id)` only (from occupancyService / MQTT slot occupancy)
- `device_control` — `io.emit(...)` (global)
- `mqtt_message` — `io.emit(...)` (generic MQTT bridge)

---

## Dependencies

### 1. Direct dependencies (depth 1)

- `backend/services/mqttService.js`
  - **External packages**:
    - `mqtt` (MQTT client library)
  - **Internal**:
    - `../models/Device`
    - `../models/DeviceTelemetry`
    - `../models/SlotOccupancyHistory`
    - `../models/Lot` (referenced but not heavily used in the shown code)
    - Socket.io instance via `setIo(io)`

- `backend/controllers/DeviceController.js`
  - **Internal**:
    - `../models/Device`
    - `../models/DeviceTelemetry`
  - **Express**:
    - Uses `req`, `res`, `req.app.get("io")` to emit socket events.

- `backend/models/Device.js`
  - **External**:
    - `mongoose`

- `backend/services/socketService.js`
  - **External**:
    - `socket.io`

- `backend/server.js`
  - **External**:
    - `express`, `cors`, `http`, `dotenv`
  - **Internal**:
    - `./mongodb`, multiple route modules, `./services/socketService`, `./services/mqttService`

### 2. Indirect dependencies (depth 2–3, high level)

- MongoDB cluster (via `mongoose` in models and `connectDB`).
- Clients of WebSockets (dashboards, kiosks, monitoring tools).
- Actual MQTT broker (e.g. Mosquitto, EMQX) configured via `MQTT_BROKER_URL`.

Generated or external systems explicitly **not** analyzed in depth:
- External MQTT broker software
- Any external ANPR system or camera firmware

---

## Visual Diagrams

### High-level data flow: device → MQTT → backend → dashboards

```mermaid
flowchart LR
    subgraph DeviceSide[IoT Device]
      D[Device Firmware<br/>MQTT Client]
    end

    subgraph MQTTBroker[MQTT Broker]
      B[(Broker)]
    end

    subgraph Backend[Backend Server]
      M[mqttService.js<br/>subscribeAll() & handleMessage()]
      DB[(MongoDB)]
      S[Socket.io<br/>socketService.js]
      DC[DeviceController.js]
    end

    subgraph Clients[Dashboards / Kiosks / Admin UI]
      C[Web App / UI<br/>Socket.io client]
    end

    D -->|publish parking/devices/{id}/status| B
    D -->|publish parking/slots/{id}/occupancy| B
    B -->|MQTT subscribe| M
    M -->|update Device / Telemetry / SlotOccupancyHistory| DB
    M -->|emit mqtt_message / slot_occupancy| S
    DC -->|emit device_control| S
    C -->|WebSocket subscribe_lot / subscribe_kiosk| S
    S -->|events: slot_occupancy, device_control, mqtt_message| C
```

### Control command path (current implementation)

```mermaid
sequenceDiagram
    participant Admin as Admin UI
    participant API as /api/devices/:device_id/control
    participant DC as DeviceController
    participant DB as MongoDB Device
    participant IO as Socket.io

    Admin->>API: POST { command, params }
    API->>DC: Express handler
    DC->>DB: findOne({ device_id })
    DC->>DB: save updated output/latest_output
    DC->>IO: emit "device_control" { device_id, command, params, at }
    IO-->>Admin: real-time confirmation event
```

> Note: MQTT is **not yet used** for outbound control here; only the WebSocket stream is used. MQTT can be added as an extra hop so that the device listens on `parking/devices/{device_id}/control`.

---

## Additional Insights

- **Role ↔ target and MQTT** (quick reference):

  | Role             | Typical target      | MQTT topic pattern                          |
  |------------------|---------------------|---------------------------------------------|
  | `sensor`         | slot or zone        | `parking/slots/{slot_id}/occupancy`, `parking/devices/{id}/status` |
  | `light`          | zone                | `parking/lights/{zone_id}/command`           |
  | `ventilation`    | zone                | `parking/ventilation/{zone_id}/command`      |
  | `gate_controller`| gate                | `parking/gates/{gate_id}/control`            |
  | `generic`        | lot / zone / other  | varies                                       |

- **Connection model**:
  - Devices never connect directly to the HTTP API; instead, they use **MQTT** (for telemetry / events) and optionally **REST** (if you expose device-specific endpoints).
  - Dashboards and kiosks connect over **WebSockets** to receive real-time event streams derived from MQTT and control commands.

- **State & observability**:
  - `Device.mqtt.last_seen_at` gives a simple heartbeat view.
  - `DeviceTelemetry` gives detailed metrics for performance and health analysis.
  - `SlotOccupancyHistory` stores ground-truth of parking slot usage.

- **Security considerations**:
  - All `/api/devices` endpoints are behind authentication middleware.
  - MQTT side security (TLS, credentials, topic ACLs) is not shown and should be enforced at the broker and client configuration.

---

## Example IoT Device Code (MQTT client)

Below is a **firmware-side pattern** you can adapt (pseudo-code / Node.js-like for clarity).  
Real devices would often use C/C++ (ESP32, STM32), MicroPython, or other languages, but the topic names and payloads remain the same.

```javascript
// Pseudo-code: device publishing status and slot occupancy
const mqtt = require("mqtt");

const DEVICE_ID = "DID123";
const SLOT_ID = "SLOT-001";
const LOT_ID = "LOT-01";
const ZONE_ID = "ZONE-A";

const client = mqtt.connect("mqtt://your-broker-ip:1883");

client.on("connect", () => {
  console.log("Device connected to broker");

  // Send a status heartbeat
  setInterval(() => {
    client.publish(
      `parking/devices/${DEVICE_ID}/status`,
      JSON.stringify({
        metrics: {
          uptime: process.uptime(),
          temperature: 42.5,
          last_event: "idle",
          error_count: 0,
          last_ping: new Date().toISOString(),
        },
      })
    );
  }, 5000);

  // Example: report occupancy change
  function reportOccupied() {
    client.publish(
      `parking/slots/${SLOT_ID}/occupancy`,
      JSON.stringify({
        lot_id: LOT_ID,
        zone_id: ZONE_ID,
        status: "occupied",
        sensor_id: DEVICE_ID,
        detection_confidence: 0.95,
      })
    );
  }
});

// (Optional future pattern)
// The device could also subscribe to control commands:
// client.subscribe(`parking/devices/${DEVICE_ID}/control`);
// client.on("message", (topic, payload) => { ... });
```

---

## Testing Strategy with Actual IoT Devices

### 1. Without real hardware (simulation)

- **Broker-level tests**:
  - Run a local MQTT broker (e.g. Mosquitto) in Docker.
  - Use `mqtt-cli` or small Node/Python scripts to publish:
    - `parking/devices/{device_id}/status`
    - `parking/slots/{slot_id}/occupancy`
  - Verify:
    - `Device.mqtt.last_seen_at` updates.
    - `DeviceTelemetry` and `SlotOccupancyHistory` documents are created.
    - WebSocket events (`mqtt_message`, `slot_occupancy`) are received by a test Socket.io client.

- **REST + WebSocket tests**:
  - Call `POST /api/devices/:device_id/control` with different `command` values.
  - Confirm:
    - `Device.output` and `latest_output` fields are updated in MongoDB.
    - A `device_control` WebSocket event is emitted with correct payload.

### 2. With a real IoT device

Checklist when bringing up actual hardware:

1. **Connectivity**:
   - Device can reach the MQTT broker IP/port.
   - Broker is configured with correct authentication and topic permissions.

2. **Topic & payload correctness**:
   - Topics match the backend expectations exactly:
     - `parking/devices/{device_id}/status`
     - `parking/slots/{slot_id}/occupancy`
   - Payload is valid JSON and includes required fields (`lot_id`, `zone_id`, `status`, etc.).

3. **Backend observation**:
   - Enable `MQTT_ENABLED=true` and correct `MQTT_BROKER_URL`.
   - Watch backend logs for `MQTT connected` and `MQTT message` activity.
   - Check MongoDB collections for new `DeviceTelemetry` and `SlotOccupancyHistory` entries.

4. **End-to-end behavior**:
   - Open the dashboard/kiosk UI.
   - Trigger physical actions (car entering/leaving a slot, device reboot).
   - Verify that:
     - Slot occupancy changes are reflected in near real-time.
     - Device heartbeat (last seen) updates reasonably quickly.
     - Any control commands from the UI are visible to the firmware (once MQTT outbound is implemented).

### 3. Regression and safety tests

- **Malformed payloads**:
  - Send invalid or partial JSON payloads.
  - Confirm that the backend:
    - Does not crash.
    - Logs errors appropriately.
    - Falls back safely when metrics or required fields are missing.

- **Load tests**:
  - Simulate many devices publishing at once.
  - Measure:
    - MongoDB write performance.
    - Socket.io broadcast throughput.
    - MQTT reconnect behavior under broker restarts.

---

## Metadata

- **Name**: `iot-devices-mqtt`
- **Primary entry points**:
  - `backend/services/mqttService.js`
  - `backend/controllers/DeviceController.js`
  - `backend/models/Device.js`
  - `backend/services/socketService.js`
  - `backend/server.js`
- **Analysis date**: 2026-02-27
- **Depth**: Up to 2–3 levels of dependencies
- **Files touched**: Read-only analysis; no backend code changed.

---

## Next Steps

- **Add outbound MQTT control**:
  - Enhance `controlDevice` to call `mqttService.publish("devices/{device_id}/control", { command, params })` so devices can listen for commands directly via MQTT.

- **Device-specific health dashboards**:
  - Build views that aggregate `DeviceTelemetry` and highlight devices with stale `mqtt.last_seen_at` or high `error_count`.

- **Hardening & security**:
  - Configure TLS and authentication for the MQTT broker.
  - Add topic-based ACLs so devices only publish/subscribe to their own topics.

- **Automated tests**:
  - Add integration tests that spin up an in-memory MQTT broker and verify full flows from MQTT publish → MongoDB writes → Socket.io events.

