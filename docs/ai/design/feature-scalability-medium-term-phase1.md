---
phase: design
title: System Design - Scalability Medium-Term Phase 1
description: Room-based slot_occupancy, SlotOccupancyHistory TTL, DeviceTelemetry sampling
---

# System Design — Scalability Medium-Term Phase 1

## Architecture Overview
**What is the high-level system structure?**

```mermaid
flowchart TB
  subgraph IoT[IoT Devices]
    S1[Sensor 1]
    S2[Sensor 2]
    D[Device Status]
  end

  subgraph MQTT[MQTT Broker]
    B[(Broker)]
  end

  subgraph Backend[Backend]
    MQ[mqttService]
    OS[occupancyService]
    IO[Socket.io]
  end

  subgraph Clients[Clients]
    C1[Dashboard Lot A - room lot:LOT1]
    C2[Dashboard Lot B - room lot:LOT2]
    C3[Kiosk - room kiosk:K1]
  end

  S1 -->|occupancy| B
  S2 -->|occupancy| B
  D -->|status| B
  B --> MQ
  MQ --> OS
  MQ -->|device status| DeviceUpdate[("Device (every msg)<br/>DeviceTelemetry (sampled)")]
  OS -->|slot_occupancy to lot:LOT1| IO
  IO -->|only if subscribed| C1
  IO -.->|not subscribed to LOT2| C2
  IO -.->|kiosk room| C3
```

**Key change:** `slot_occupancy` is emitted to `io.to('lot:' + lot_id)` instead of `io.emit()`, so only clients in that room receive it. Clients in `lot:LOT1` receive updates; clients only in `kiosk:K1` do not—unless they also call `subscribe_lot`.

**Technology stack:** No new technologies. Changes use the existing stack (Node.js, Express, MongoDB, Socket.io, MQTT).

## Data Models

### SlotOccupancyHistory (TTL)

- Add TTL index on `detected_at`:
  ```javascript
  SlotOccupancyHistorySchema.index(
    { detected_at: 1 },
    { expireAfterSeconds: 7776000 }  // 90 days (configurable)
  );
  ```
- MongoDB TTL monitor deletes documents automatically.
- Existing indexes remain; no schema change.

### DeviceTelemetry (sampling)

- No schema change.
- **Behavior change:** Only insert when sampling logic allows (e.g. 1 per minute per device, or 1 in N messages).
- **First message:** The first status message per device is always stored (no prior `lastStoredAt`); subsequent samples follow the configured interval.
- `Device.mqtt.last_message` and `Device.mqtt.last_seen_at` still updated on every message (unchanged).

### Device (unchanged)

- `Device` model unchanged.
- `mqtt.last_seen_at` continues to update on every status message.

## API Design

No new REST endpoints. Changes are internal:

| Component | Change |
|-----------|--------|
| `occupancyService.reportOccupancy` | Emit to `io.to('lot:' + lot_id)` instead of `io.emit` |
| `mqttService.handleMessage` (slots) | Pass `io` to `reportOccupancy`; emit behavior comes from occupancyService |
| `mqttService.handleMessage` (devices) | Add sampling before `DeviceTelemetry` insert |
| `SlotOccupancyHistory` model | Add TTL index |

### Socket.io client contract (documentation)

Clients must call `socket.emit('subscribe_lot', lot_id)` after connection to receive `slot_occupancy` for that lot. Existing room support in `socketService.js` already handles this.

## Component Breakdown

| Component | File | Responsibility |
|-----------|------|-----------------|
| Occupancy service | `backend/services/occupancyService.js` | Change emit from `io.emit` to `io.to('lot:' + lot_id).emit` |
| MQTT service | `backend/services/mqttService.js` | Add DeviceTelemetry sampling (skip insert when not sampling) |
| SlotOccupancyHistory model | `backend/models/SlotOccupancyHistory.js` | Add TTL index |
| Socket service | `backend/services/socketService.js` | No code change; document `subscribe_lot` requirement |
| Config | `.env.example` (env vars) | Add `SLOT_OCCUPANCY_HISTORY_TTL_DAYS`, `DEVICE_TELEMETRY_SAMPLE_INTERVAL_MS`; optionally add to `configSchema.js` |

## Design Decisions

### 1. Room-based emit (not room + global)

**Decision:** Emit only to `lot:{lot_id}`.

**Rationale:** Reduces broadcast load; clients that need updates must subscribe. Clear contract.

**Alternative:** Emit to both room and global for backward compatibility during transition. Rejected to avoid ongoing double-broadcast.

### 2. TTL on `detected_at` (not separate expiry field)

**Decision:** Use `detected_at` for TTL index.

**Rationale:** `detected_at` already exists and represents when the event occurred; MongoDB TTL uses single-date field. No new field needed.

### 3. Time-based DeviceTelemetry sampling

**Decision:** Sample by interval (e.g. max 1 insert per device per minute) rather than ratio.

**Rationale:** Predictable write rate; ratio can still allow bursts if devices send very fast. Interval (e.g. 60 seconds) gives consistent cap per device.

**Implementation:** In-memory map `device_id -> lastStoredAt`; insert only if `now - lastStoredAt >= interval`. When no prior value exists, the first message is always stored. Optional: persist last-stored in Redis later for multi-instance.

## Non-Functional Requirements

| Requirement | Target |
|-------------|--------|
| **Performance** | Clients in `lot:X` receive only slot updates for lot X; no cross-lot broadcast. |
| **Scalability** | SlotOccupancyHistory size bounded by TTL; DeviceTelemetry writes reduced by ~90% with 60s interval. |
| **Backward compatibility** | Breaking: clients must `subscribe_lot` to receive `slot_occupancy`. Document clearly. |
| **Configurability** | TTL days and telemetry interval via env vars. |
| **Security** | No new security surface; existing JWT/auth unchanged. |
| **Reliability** | In-memory telemetry map lost on restart; devices will re-send status. Acceptable for Phase 1. |
