---
phase: testing
title: Testing Strategy - Scalability Medium-Term Phase 1
description: Tests for room-based emit, TTL, DeviceTelemetry sampling
---

# Testing Strategy — Scalability Medium-Term Phase 1

## Test Coverage Goals
- Unit/integration tests for changed code paths
- Verify room-based emit behavior (subscribed vs. not subscribed)
- Verify DeviceTelemetry sampling (interval respected)
- Verify TTL index exists (smoke)
- No regression in existing occupancy or device flows

## Unit Tests

### occupancyService.reportOccupancy
- [x] **Existing:** Occupancy report updates Lot slot and creates history (unchanged behavior) — `occupancyService.test.js`
- [x] **New:** When `io` provided, emits to `io.to('lot:' + lot_id)` (mock `io.to().emit`, assert room and payload) — `occupancyService.test.js` ("emits slot_occupancy to lot room when io is provided")
- [x] **New:** Does not call global `io.emit` (room-only) — same test asserts `io.to('lot:LOT1').emit`

### mqttService device status handler
- [x] **New:** Two status messages within interval → only 1 DeviceTelemetry; Device updated twice — `mqttService.telemetrySampling.test.js`
- [x] **New:** First message with metrics creates DeviceTelemetry — `mqttService.telemetrySampling.test.js`
- [x] **New:** Status without metrics: Device updated, no DeviceTelemetry — `mqttService.telemetrySampling.test.js`
- [x] **New:** After clearTelemetrySamplingState, next message creates DeviceTelemetry again — `mqttService.telemetrySampling.test.js`
- [ ] **Deferred:** Two messages 61+ seconds apart → 2 DeviceTelemetry (would require fake timers or slow test; covered by logic)

### SlotOccupancyHistory
- [x] **Smoke:** Model loads with TTL index (validated at runtime) — `SlotOccupancyHistory` required by occupancy tests; migration script `addOccupancyTTLIndex.js` creates index on existing collections

## Integration Tests

### Room-based slot_occupancy emit
- [x] **Scenario:** Client in lot room receives `slot_occupancy`; client not in room does not — `slotOccupancy.room.integration.test.js` (one client subscribes to lot, one does not; POST occupancy; assert only subscribed client receives)
- [x] **Scenario:** Client that never calls `subscribe_lot` does not receive — same test (clientNotInRoom has no subscribe_lot)

### DeviceTelemetry sampling
- [x] **Scenario:** Multiple status messages within interval → single DeviceTelemetry per device — covered by unit test (2 messages → 1 telemetry)
- [ ] **Deferred:** Two messages 65s apart → 2 DeviceTelemetry (unit logic + interval constant; integration with real delay optional)

### Occupancy flow (regression)
- [x] REST `POST .../occupancy` still works and updates Lot + history — `occupancy.integration.test.js`
- [ ] MQTT occupancy flow — manual or with in-memory broker (deferred)

## Test Data
- Use test lot/zone/slot from existing fixtures
- Device IDs: `test-device-1`, etc.
- SlotOccupancyHistory: create sample docs if testing TTL behavior (optional; TTL delete is async)

## Test Files Summary

| File | Type | Description |
|------|------|--------------|
| `__tests__/occupancyService.test.js` | Unit | reportOccupancy: room emit, no emit when io null, history/Lot updates |
| `__tests__/mqttService.telemetrySampling.test.js` | Unit | DeviceTelemetry sampling: first message, two within interval, no metrics, clear state |
| `__tests__/slotOccupancy.room.integration.test.js` | Integration | Socket.io: client in lot room receives slot_occupancy; client not in room does not |
| `__tests__/occupancy.integration.test.js` | Integration | REST occupancy POST/GET (regression) |

## Test Reporting & Coverage
- Run: `npm test` from backend (all tests)
- Scalability-related: `npm test -- --testPathPattern="occupancyService|mqttService.telemetrySampling|slotOccupancy.room" --runInBand`
- Coverage: `npm test -- --coverage` — target: `occupancyService.js` 100%, sampling paths in `mqttService.js` covered by telemetrySampling tests; overall mqttService coverage lower due to connect/subscribe (not in scope)

## Coverage Gaps & Follow-up
- **mqttService.js** overall coverage ~36%: connect, subscribe, and non-device handlers are untested (unit tests focus on device status + telemetry sampling). Acceptable for Phase 1.
- **Time-based scenarios:** Tests that require 61+ second gaps (two DeviceTelemetry inserts) are deferred; use fake timers or manual verification if needed.
- **MQTT occupancy integration:** Full MQTT → occupancyService → room emit flow can be covered by an in-memory broker in a future iteration.

## Manual Testing
- [ ] Dashboard: Connect, call `subscribe_lot(lot_id)`, verify occupancy updates appear
- [ ] Dashboard: Do not call `subscribe_lot`, verify no occupancy updates (or document expected behavior)
- [ ] After deploy: Check SlotOccupancyHistory collection indexes include TTL on `detected_at`
- [ ] Device status: Send multiple MQTT status messages; verify DeviceTelemetry count is sampled

## Performance Testing (optional)
- Simulate 100 concurrent occupancy reports; verify no slowdown
- Simulate 50 devices sending status every 5s; verify DeviceTelemetry write count ~50 per minute (not 600)
