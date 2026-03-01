---
phase: implementation
title: Implementation Guide - Scalability Medium-Term Phase 1
description: Room-based slot_occupancy, SlotOccupancyHistory TTL, DeviceTelemetry sampling
---

# Implementation Guide — Scalability Medium-Term Phase 1

## Summary
Three changes to improve scalability for IoT and real-time occupancy:
1. Emit `slot_occupancy` only to clients in `lot:{lot_id}` room
2. Add TTL index on `SlotOccupancyHistory.detected_at`
3. Sample `DeviceTelemetry` inserts (time-based interval per device)

## Development Setup
No new dependencies. Ensure MongoDB 5.0+ for TTL index support.

## Code Changes

### 1. Room-based slot_occupancy emit

**File:** `backend/services/occupancyService.js`

**Change:** Replace global emit with room-scoped emit.

```javascript
// Before (line ~80):
if (io) {
  io.emit('slot_occupancy', { lot_id, zone_id, slot_id, status, ... });
}

// After:
if (io) {
  io.to('lot:' + lot_id).emit('slot_occupancy', {
    lot_id,
    zone_id: resolvedZoneId,
    slot_id: resolvedSlotId,
    status: newStatus,
    detected_at: record.detected_at,
    detector_id: record.detector_id,
    detection_confidence: record.detection_confidence,
  });
}
```

**Note:** `lot_id` is already in scope; ensure no typo. Clients must call `socket.emit('subscribe_lot', lot_id)` to receive.

---

### 2. SlotOccupancyHistory TTL index

**File:** `backend/models/SlotOccupancyHistory.js`

**Add config:** Either read from env directly or add to `configSchema.js`. For env-only (simpler):

```javascript
const TTL_DAYS = parseInt(process.env.SLOT_OCCUPANCY_HISTORY_TTL_DAYS || '90', 10);
const EXPIRE_SECONDS = TTL_DAYS * 24 * 60 * 60;

SlotOccupancyHistorySchema.index(
  { detected_at: 1 },
  { expireAfterSeconds: EXPIRE_SECONDS }
);
```

**Alternative (configService):** Add to `configSchema.js`:
- `slot_occupancy_history_ttl_days`: type `number`, default `90`, effect `RESTART_REQUIRED`
- `KEY_TO_ENV`: `slot_occupancy_history_ttl_days` → `SLOT_OCCUPANCY_HISTORY_TTL_DAYS`

Then in model:
```javascript
const configService = require('../services/configService');
const ttlDays = configService.get('slot_occupancy_history_ttl_days') || 90;
SlotOccupancyHistorySchema.index(
  { detected_at: 1 },
  { expireAfterSeconds: ttlDays * 86400 }
);
```

**Migration:** For existing collections, create index via script or `db.collection.createIndex()`. MongoDB builds TTL index in background; large collections may take time.

**Optional script:** `backend/scripts/addOccupancyTTLIndex.js`:
```javascript
const mongoose = require('mongoose');
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const SlotOccupancyHistory = require('../models/SlotOccupancyHistory');

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  const ttlDays = parseInt(process.env.SLOT_OCCUPANCY_HISTORY_TTL_DAYS || '90', 10);
  await SlotOccupancyHistory.collection.createIndex(
    { detected_at: 1 },
    { expireAfterSeconds: ttlDays * 86400 }
  );
  console.log('TTL index created');
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
```

---

### 3. DeviceTelemetry sampling

**File:** `backend/services/mqttService.js`

**Add:** In-memory map `deviceId -> lastStoredAt`. Before `DeviceTelemetry` insert, check interval.

```javascript
// At top of file (after let client, let io):
const deviceTelemetryLastStored = new Map();
const TELEMETRY_INTERVAL_MS = parseInt(
  process.env.DEVICE_TELEMETRY_SAMPLE_INTERVAL_MS || '60000',
  10
);

// In handleMessage, case "devices", before DeviceTelemetry insert:
if (typeof data === 'object' && data.metrics) {
  const now = Date.now();
  const last = deviceTelemetryLastStored.get(deviceId) || 0;
  if (now - last >= TELEMETRY_INTERVAL_MS) {
    deviceTelemetryLastStored.set(deviceId, now);
    const telemetry = new DeviceTelemetry({
      device_id: deviceId,
      timestamp: new Date(),
      metrics: data.metrics,
    });
    await telemetry.save().catch(() => {});
  }
}
```

**Note:** `Device` update (`mqtt.last_message`, `mqtt.last_seen_at`) stays **outside** this block—runs on every message. Only `DeviceTelemetry` insert is sampled.

**Config alternative:** Add `device_telemetry_sample_interval_ms` to configSchema if desired.

---

### 4. Config and env

**File:** `backend/.env.example`

Add:
```
# Scalability (Phase 1)
SLOT_OCCUPANCY_HISTORY_TTL_DAYS=90
DEVICE_TELEMETRY_SAMPLE_INTERVAL_MS=60000
```

**File:** `backend/lib/configSchema.js` (optional)

If using configService for these values, add to SCHEMA and KEY_TO_ENV as shown in Task 2 above.

---

## Integration Points

| Component | Interaction |
|-----------|-------------|
| Socket.io | `io.to('lot:' + lot_id)` — rooms already exist; `subscribe_lot` handler in socketService |
| MongoDB | TTL index on SlotOccupancyHistory; no migration for schema |
| mqttService | Device status handler; Device model, DeviceTelemetry model |
| configService | Optional; can use process.env directly for simplicity |

---

## Error Handling

- **TTL index:** If index creation fails (e.g. duplicate name), log and continue; existing indexes remain.
- **DeviceTelemetry save:** Already has `.catch(() => {})`; sampling adds no new failure paths.
- **occupancyService:** No new error paths; emit is fire-and-forget.

---

## Performance Considerations

- **Room emit:** Reduces broadcast scope; clients only receive relevant events.
- **TTL:** MongoDB TTL monitor runs every 60 seconds; deletes are asynchronous.
- **Telemetry map:** Bounded by device count; no eviction needed for typical deployments. Restart clears map.

---

## Client Migration

**Breaking change:** Clients that relied on global `slot_occupancy` must now:

```javascript
socket.emit('subscribe_lot', 'LOT1');  // or whatever lot_id they care about
socket.on('slot_occupancy', (data) => { /* handle */ });
```

Document in API handoff, Socket.io docs, and `knowledge-iot-devices-mqtt.md`.
