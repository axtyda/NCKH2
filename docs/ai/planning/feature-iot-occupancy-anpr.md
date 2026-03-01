# Plan: Slot Occupancy Sensor + ANPR/LPR Camera

Focused plan for the two IoT device types: **slot occupancy sensor** (vehicle detector) and **ANPR/LPR camera**. Aligns with existing backend (occupancyService, mqttService, attach-plate) and fills gaps.

---

## Current state


| Area               | Status                                                                                                                                                                                    |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Slot occupancy** | Implemented. MQTT `parking/slots/{slot_id}/occupancy` → `occupancyService.reportOccupancy()` → history, Lot slot update, Socket.IO `slot_occupancy`. REST `POST .../occupancy` same path. |
| **ANPR MQTT**      | Subscribed and forwarded only. `parking/anpr/{camera_id}/plate` → `io.emit("mqtt_message")`. No session attach from MQTT.                                                                 |
| **ANPR → session** | Only via REST: `POST /api/sessions/:session_id/attach-plate` with `license_plate`, `anpr`, `media`, `gate_id`, `device_id`.                                                               |


---

## Goals

1. **Slot occupancy sensor** — Treat as production-ready: document contract, pairing, and optional hardening (validation, idempotency).
2. **ANPR camera** — Define MQTT payload and either (A) keep gateway-calls-REST, or (B) add MQTT→session auto-attach so camera/gate can publish plate and backend attaches to the right session.

---

## Phase 1: Slot occupancy sensor (document & harden)

### 1.1 Document contract and ops

- **Payload schema** (for `parking/slots/{slot_id}/occupancy`):
  - Required: `lot_id`, `zone_id`, `status` (`"occupied"`  `"vacant"`).
  - Optional: `detection_confidence`, `sensor_id` / `detector_id`, `session_id`.
- **Topic:** `slot_id` in topic must match a slot in the lot (same as `zone_id`/slot identity in payload if needed).
- **Pairing:** One sensor per slot (or one device publishing for multiple slots with different `slot_id` in topic). Use `POST /api/devices/:device_id/pair` with `kind: "slot"` and `lot_id`, `zone_id`, `slot_id`; set `role: "sensor"`.
- **Heartbeat (optional):** Sensor can also publish to `parking/devices/{device_id}/status` for `last_seen_at` and telemetry.

**Deliverable:** Add a short “Slot occupancy sensor” section to `docs/ai/implementation/knowledge-iot-devices-mqtt.md` (or a dedicated `docs/ai/design/iot-occupancy-anpr-contracts.md`) with the above payload and pairing steps.

### 1.2 Optional backend hardening

- **Validation:** In `mqttService` slot handler, optionally ensure `slot_id` (from topic) resolves via `resolveLotZoneSlot(lot_id, zone_id, slot_id)` before calling `reportOccupancy` (already done inside `reportOccupancy`; it throws if not found — no change strictly required).
- **Idempotency:** If the same sensor sends duplicate “occupied” in quick succession, current code is already idempotent (last write wins; history record each time). Optional: throttle or coalesce updates per slot in a short window if needed later.

**Deliverable:** Either “no code change” or a small validation log when payload is malformed (e.g. missing `lot_id`/`zone_id`).

---

## Phase 2: ANPR/LPR camera — payload and integration strategy

### 2.1 MQTT payload contract

Define the payload for `parking/anpr/{camera_id}/plate`:


| Field                 | Type     | Required    | Description                                                                   |
| --------------------- | -------- | ----------- | ----------------------------------------------------------------------------- |
| `plate`               | string   | Yes         | Recognized plate (normalized uppercase).                                      |
| `confidence`          | number   | No          | 0–1. Used for `session.review.needs_review` (existing threshold).             |
| `candidates`          | string[] | No          | Alternative plates.                                                           |
| `session_id`          | string   | Conditional | If present, backend can auto-attach to this session.                          |
| `gate_id`             | string   | No          | Gate where capture occurred; used if auto-attach by “latest session at gate”. |
| `lot_id`              | string   | No          | For “latest session at gate” lookup.                                          |
| `device_id`           | string   | No          | Camera device_id (for session.media/device_id).                               |
| `image_url` / `media` | —        | No          | Optional; map to session.media if attaching.                                  |


### 2.2 Integration options

**Option A — Gateway calls REST (no backend change)**  

- Camera/gateway gets `session_id` from entry flow (e.g. kiosk sends to gateway after RFID scan).  
- Gateway publishes to MQTT for dashboards and/or calls `POST /api/sessions/:session_id/attach-plate` with the same payload.  
- Backend stays as-is; document that ANPR can use REST with the same body shape.

**Option B — MQTT → session auto-attach (backend change)**  

- When message received on `parking/anpr/{camera_id}/plate`:  
  - If payload has `session_id`: load session, apply attach-plate logic (license_plate, anpr, media, gate_id, device_id), save, emit.  
  - Else if `gate_id` (+ optional `lot_id`) and no `session_id`: find “latest ongoing session for that gate without plate” (e.g. `Session.findOne({ status: 'ongoing', gate_id, $or: [{ license_plate: null }, { license_plate: '' }] }).sort({ start_time: -1 })`) and attach.
- Reuse same business logic as `attachPlate` (e.g. extract to `sessionService.attachPlateToSession(session, payload)` or call existing internal helper) to avoid duplication.

**Recommendation:** Start with **Option A** (document REST + payload); add **Option B** in a follow-up task once you want “camera publishes only to MQTT” without a gateway calling REST.

### 2.3 Device pairing

- Create/pair ANPR camera as Device with `role: "sensor"`, `target.kind: "gate"` (or `"zone"`), `gate_id` (and optionally `lot_id`).  
- `camera_id` in topic can match `device_id` so dashboards and auto-attach (if Option B) can correlate.

---

## Phase 3: Implementation tasks (concise)


| #   | Task                                                                                                                                                               | Owner / phase |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------- |
| 1   | Document slot occupancy payload + pairing in knowledge or design doc                                                                                               | Phase 1       |
| 2   | Optional: log or reject malformed occupancy payloads (missing lot_id/zone_id)                                                                                      | Phase 1       |
| 3   | Document ANPR MQTT payload and Option A (REST attach-plate) in same doc                                                                                            | Phase 2       |
| 4   | If Option B: add `mqttService` handler for `anpr` that resolves session (by session_id or gate_id + latest) and calls attach-plate logic; emit Socket.IO if needed | Phase 2       |
| 5   | If Option B: extract attach-plate logic into a shared function used by SessionController and mqttService                                                           | Phase 2       |
| 6   | Add integration test: MQTT slot occupancy → DB + Socket.IO                                                                                                         | Phase 3       |
| 7   | Add integration test: MQTT ANPR with session_id → session updated (if Option B)                                                                                    | Phase 3       |


---

## Phase 4: Testing strategy

- **Occupancy:** Publish to `parking/slots/{slot_id}/occupancy` with valid `lot_id`, `zone_id`, `status`; assert `SlotOccupancyHistory` created, Lot slot `isOccupied`/`status` updated, and (if Socket.IO client subscribed to lot) `slot_occupancy` received.
- **ANPR Option A:** No new backend test; optional E2E: gateway calls attach-plate after MQTT publish.  
- **ANPR Option B:** Publish to `parking/anpr/{camera_id}/plate` with `session_id` (and optional `gate_id`); assert session gets `license_plate`/`anpr`/`review`; optional test with `gate_id` only (latest session at gate).

---

## Summary

- **Slot occupancy:** Already implemented; focus on documentation and optional validation.
- **ANPR:** Define MQTT payload; support REST-only (Option A) first; add MQTT→session auto-attach (Option B) when you want camera-only integration.
- **Order:** Phase 1 (doc + optional hardening) → Phase 2 (ANPR contract + Option A doc, then Option B if desired) → Phase 3 (implementation tasks) → Phase 4 (tests).

