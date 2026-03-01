---
phase: planning
title: Project Planning - Scalability Medium-Term Phase 1
description: Task breakdown for room-based emit, TTL, DeviceTelemetry sampling
---

# Project Planning — Scalability Medium-Term Phase 1

## Current State (as of last update)

**Implementation status:** Complete. All four tasks implemented and tested.

- `occupancyService.js` emits `slot_occupancy` to `io.to('lot:' + lot_id)` only.
- `SlotOccupancyHistory` has TTL index on `detected_at`; migration script `scripts/addOccupancyTTLIndex.js` added.
- `mqttService.js` samples `DeviceTelemetry` by interval (in-memory Map); `Device` still updated on every message.
- `.env.example` and `configSchema.js` include `SLOT_OCCUPANCY_HISTORY_TTL_DAYS` and `DEVICE_TELEMETRY_SAMPLE_INTERVAL_MS`.

**Risks:** None. Room-only emit is in place; clients must call `subscribe_lot(lot_id)` to receive occupancy (documented).

---

## Milestones
**What are the major checkpoints?**

- [x] **M1:** Room-based `slot_occupancy` emit implemented and tested
- [x] **M2:** SlotOccupancyHistory TTL index added and migration documented
- [x] **M3:** DeviceTelemetry sampling implemented and tested
- [x] **M4:** Documentation updated; config vars documented; all tests pass

## Task Breakdown
**What specific work needs to be done?**

### Task 1: Room-based slot_occupancy emit
- [x] **1.1** In `occupancyService.js`, change `io.emit('slot_occupancy', ...)` to `io.to('lot:' + lot_id).emit('slot_occupancy', ...)` (when `io` is provided)
- [x] **1.2** Ensure `lot_id` is always passed correctly (already available in `reportOccupancy`)
- [x] **1.3** Update `knowledge-iot-devices-mqtt.md` or socket docs: clients must call `subscribe_lot(lot_id)` to receive occupancy updates
- [x] **1.4** Add/update integration test: client in room receives event; client not in room does not

**Effort:** ~1–2 hours

### Task 2: SlotOccupancyHistory TTL index
- [x] **2.1** Add config: `SLOT_OCCUPANCY_HISTORY_TTL_DAYS` (default 90) to `configSchema.js` and `.env.example`
- [x] **2.2** In `SlotOccupancyHistory.js`, add TTL index on `detected_at` with `expireAfterSeconds` from config (or default 7776000 = 90 days)
- [x] **2.3** Create migration script `scripts/addOccupancyTTLIndex.js` to add index on existing collection (or document manual step)
- [x] **2.4** Document: TTL index creation on large collections may take time; run during low traffic

**Effort:** ~1–2 hours

### Task 3: DeviceTelemetry sampling
- [x] **3.1** Add config: `DEVICE_TELEMETRY_SAMPLE_INTERVAL_MS` (default 60000 = 1 min) to `configSchema.js` and `.env.example`
- [x] **3.2** In `mqttService.js` device status handler: before `DeviceTelemetry` insert, check last-stored time per `device_id` (in-memory Map); insert only if `now - lastStored >= interval`
- [x] **3.3** Ensure `Device` update (`mqtt.last_message`, `mqtt.last_seen_at`) still runs on every message—only telemetry insert is sampled
- [x] **3.4** Add unit or integration test: multiple status messages within interval → only 1 DeviceTelemetry; Device last_seen_at updated each time

**Effort:** ~1–2 hours

### Task 4: Documentation and config
- [x] **4.1** Update `docs/ai/implementation/knowledge-iot-devices-mqtt.md` with Socket.io room requirement and new config vars
- [x] **4.2** Update root `README.md` or `.env.example` with new env vars
- [x] **4.3** Update `docs/ai/implementation/knowledge-top-level-features.md` if needed (scalability section)

**Effort:** ~30 min

## Dependencies
**What needs to happen in what order?**

- Tasks 1, 2, 3 are independent; can be done in parallel.
- Task 4 depends on 1, 2, 3 being complete for accurate documentation.

## Implementation Order

| Order | Task | Rationale |
|-------|------|------------|
| 1 | Task 1 (room-based emit) | Highest impact; quick win |
| 2 | Task 2 (TTL) | Prevents unbounded growth; low risk |
| 3 | Task 3 (DeviceTelemetry sampling) | Reduces write load |
| 4 | Task 4 (docs) | After behavior is finalized |

## Timeline & Estimates

| Phase | Effort | Notes |
|-------|--------|-------|
| Task 1 | 1–2 h | Code + test |
| Task 2 | 1–2 h | Model + migration script |
| Task 3 | 1–2 h | Sampling logic + test |
| Task 4 | 0.5 h | Docs |
| **Total** | **4–6.5 h** | Single developer |

## Risks & Mitigation

| Risk | Mitigation |
|------|------------|
| Clients don't call `subscribe_lot` → no updates | Document clearly; consider optional global emit for transition period if stakeholders need it |
| TTL index on large collection blocks | Run migration during low traffic; MongoDB creates index in background |
| In-memory sampling map grows | Bounded by number of devices; restart clears it. For multi-instance, would need Redis (out of scope) |

## Resources Needed

- MongoDB 5.0+ (TTL indexes supported)
- No new dependencies
- Access to `configService` for new env vars

---

## Task Status (reconciled)

| Task | Status | Notes |
|------|--------|-------|
| **Task 1** Room-based emit | Done | io.to('lot:' + lot_id).emit; integration test in slotOccupancy.room.integration.test.js |
| **Task 2** TTL index | Done | configSchema, model index, scripts/addOccupancyTTLIndex.js |
| **Task 3** DeviceTelemetry sampling | Done | mqttService Map + interval; mqttService.telemetrySampling.test.js |
| **Task 4** Documentation | Done | knowledge-iot-devices-mqtt.md, .env.example |

### Suggested Next Steps
- Run full test suite. For existing DBs, run `node scripts/addOccupancyTTLIndex.js` during low traffic to add TTL index.

### Blockers / Risks
- None.
