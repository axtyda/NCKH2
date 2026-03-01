# IoT Devices Inventory — Parking Lot System

This document lists **all possible IoT device types** for the parking system, aligned with backend roles, MQTT topics, and session/occupancy flows. Use it to decide what hardware to deploy and how to pair it in the backend.

**References:**
- Device model & roles: `backend/models/Device.js`
- MQTT topics & handling: `backend/services/mqttService.js`, `docs/ai/implementation/knowledge-iot-devices-mqtt.md`

---

## 1. Device roles (backend enum)

The backend supports five **roles**; each device is paired to a **target** (lot, zone, slot, or gate):

| Role               | Purpose                                      | Typical target |
|--------------------|----------------------------------------------|----------------|
| `sensor`           | Occupancy, ANPR, environmental sensing       | slot, zone, gate |
| `light`            | Zone lighting control                        | zone |
| `ventilation`      | Zone fans/ventilation                        | zone |
| `gate_controller` | Barrier / gate open/close                    | gate |
| `generic`          | Other (displays, kiosk peripherals, etc.)   | lot, zone, other |

---

## 2. Complete list of possible devices

### 2.1 Sensing / input devices (role: **sensor**)

| # | Device type | Purpose | Target | MQTT / API | Notes |
|---|-------------|---------|--------|------------|--------|
| 1 | **Slot occupancy sensor** (vehicle detector) | Detect car in/out per parking slot | `slot` (lot_id, zone_id, slot_id) | Publish: `parking/slots/{slot_id}/occupancy`; optional: `parking/devices/{device_id}/status` | One per slot (or one sensor covering multiple slots if firmware maps to slot_id). Payload: `lot_id`, `zone_id`, `status` (occupied/vacant), optional `detection_confidence`. |
| 2 | **ANPR / LPR camera** (entry or exit) | Capture license plate for session attach / lookup | `gate` or `zone` | Publish: `parking/anpr/{camera_id}/plate`; optional: `parking/devices/{device_id}/status` | Backend forwards to clients; attach-plate flow can consume plate events. |
| 3 | **Environmental sensor** (zone) | Temperature, humidity, CO₂, etc. (for ventilation/comfort) | `zone` | Publish: `parking/devices/{device_id}/status` with `metrics` | Stored in DeviceTelemetry; can drive ventilation/lighting rules later. |
| 4 | **Gate presence / loop detector** | Vehicle at gate (trigger ANPR or gate logic) | `gate` | Publish: `parking/devices/{device_id}/status` or custom topic | Use `generic` if not strictly occupancy; can drive “vehicle at gate” events. |

### 2.2 Actuator / output devices

| # | Device type | Purpose | Target | MQTT / API | Notes |
|---|-------------|---------|--------|------------|--------|
| 5 | **Gate / barrier controller** | Open/close barrier on entry or exit | `gate` (gate_id) | Subscribe: `parking/gates/{gate_id}/control` | Backend publishes `open_gate` (with `duration_ms`) on session entry; 503 if MQTT down and gate has paired controller. Commands: `open_gate`, `close_gate`. |
| 6 | **Zone lighting controller** | Turn zone lights on/off (or dim) | `zone` | Subscribe: `parking/lights/{zone_id}/command` | Commands e.g. `turn_on`, `turn_off`; optional `params` (brightness). Control via `POST /api/devices/:device_id/control` (today only WebSocket; MQTT publish can be added). |
| 7 | **Zone ventilation controller** | Control fans/ventilation per zone | `zone` | Subscribe: `parking/ventilation/{zone_id}/command` | Same pattern as lights. Add to `subscribeAll()` when implementing. |

### 2.3 Optional / generic devices

| # | Device type | Purpose | Target | MQTT / API | Notes |
|---|-------------|---------|--------|------------|--------|
| 8 | **Wayfinding / signage controller** | Drive signs (e.g. “Free slots: B2”) | `zone` or `lot` | Custom or `parking/devices/{device_id}/control` | Use role `generic`; control via API; optional MQTT topic. |
| 9 | **Kiosk peripheral** (e.g. card reader, printer) | Hardware tied to a kiosk | `lot` or none | `parking/devices/{device_id}/status` for health | Register as device for status/telemetry; control if needed. |
| 10 | **Reserved / future** | e.g. EV charger status, display panels | — | — | Add new role or use `generic` when requirements are clear. |

---

## 3. Summary by category

**Minimum set for core flows:**
- **Slot occupancy:** (1) Slot occupancy sensor × N (one per slot or per group).
- **Entry/exit:** (5) Gate controller per gate; optionally (2) ANPR camera per gate.

**Optional but common:**
- (2) ANPR at entry/exit for plate capture and attach-plate.
- (6) Zone lighting and (7) zone ventilation for comfort and energy rules.
- (3) Environmental sensor if you automate ventilation/lighting.

**Optional / future:**
- (4) Gate loop detector, (8) wayfinding, (9) kiosk peripherals, (10) others.

---

## 4. Mapping to backend

| Device type | Backend role | target.kind | Key IDs |
|-------------|--------------|-------------|---------|
| Slot occupancy sensor | `sensor` | `slot` | lot_id, zone_id, slot_id |
| ANPR camera | `sensor` | `gate` or `zone` | gate_id or zone_id (+ lot_id) |
| Environmental sensor | `sensor` | `zone` | zone_id, lot_id |
| Gate controller | `gate_controller` | `gate` | gate_id (must match lot’s gate) |
| Zone lighting | `light` | `zone` | zone_id, lot_id |
| Zone ventilation | `ventilation` | `zone` | zone_id, lot_id |
| Wayfinding / kiosk / other | `generic` | `lot` / `zone` / — | as needed |

**Pairing:** Use `POST /api/devices/:device_id/pair` with body `{ kind, lot_id?, zone_id?, slot_id?, gate_id? }` and set `role` in body or via `PUT /api/devices/:device_id`.

---

## 5. MQTT topic quick reference

| Topic | Direction | Used by |
|-------|-----------|--------|
| `parking/devices/{device_id}/status` | Device → Backend | Any device (heartbeat, telemetry) |
| `parking/slots/{slot_id}/occupancy` | Device → Backend | Slot occupancy sensors |
| `parking/anpr/{camera_id}/plate` | Device → Backend | ANPR cameras |
| `parking/gates/{gate_id}/control` | Backend → Device | Gate controllers |
| `parking/lights/{zone_id}/command` | Backend → Device | Lighting controllers |
| `parking/ventilation/{zone_id}/command` | Backend → Device | Ventilation controllers |

---

## 6. Next steps

- **Requirements:** Decide which of the above devices are in scope for Phase 1 (e.g. occupancy + gates + optional ANPR).
- **Ventilation:** Add `parking/ventilation/+/command` to `mqttService.subscribeAll()` when implementing zone ventilation.
- **Outbound MQTT:** Implement publishing from `controlDevice` to the above command topics so devices receive commands via MQTT, not only WebSocket.
- **Design docs:** Add hardware specs (protocols, power, mounting) in a separate doc or extend this one per device type.
