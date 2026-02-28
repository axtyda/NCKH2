---
phase: testing
title: Testing Strategy — Occupancy & MQTT Integration
description: Testing approach for slot occupancy updates from REST API and IoT devices via MQTT
---

# Testing Strategy — Occupancy & MQTT Integration

## Overview

Slot occupancy is reported by:
1. **REST API**: `POST /api/lots/:lot_id/zones/:zone_id/slots/:slot_id/occupancy`
2. **MQTT**: IoT devices (e.g. detector-iot-1 paired with Slot 1) publish to `parking/slots/{slot_id}/occupancy`

Both paths delegate to **occupancyService**, which:
- Creates `SlotOccupancyHistory` record
- Updates Lot embedded slot (`isOccupied`, `status`)
- Emits Socket.IO `slot_occupancy` event

Design: [knowledge-iot-devices-mqtt.md](../implementation/knowledge-iot-devices-mqtt.md)

## Test Coverage Goals

- Unit test coverage: **100%** of occupancyService
- Integration tests: REST API flow, slot update verification, 404 handling
- MQTT path: indirectly validated (same service as REST); explicit MQTT tests deferred (require broker)

## Unit Tests

**File:** `__tests__/occupancyService.test.js`

### occupancyService.reportOccupancy

- [x] **Happy path occupied**: Valid lot/zone/slot, status "occupied" → history created, slot isOccupied=true, status=unavailable
- [x] **Happy path vacant**: status "vacant" → slot isOccupied=false, status=available
- [x] **Optional fields**: sensor_id, detector_id, session_id, detection_confidence stored in history
- [x] **Io emit**: When io provided, emits slot_occupancy
- [x] **Io null**: When io=null, no emit (no throw)
- [x] **Throws Lot not found**: 404 path
- [x] **Throws Zone not found**: 404 path
- [x] **Throws Slot not found**: 404 path

## Integration Tests

**File:** `__tests__/occupancy.integration.test.js`

- [x] **POST occupancy occupied**: Creates lot+zone+slot, POST status=occupied → 201, slot isOccupied=true in Lot
- [x] **POST occupancy vacant**: After occupied, POST vacant → slot isOccupied=false
- [x] **History created**: SlotOccupancyHistory has correct slot_id, lot_id, zone_id, status
- [x] **404 lot not found**: Invalid lot_id → 404
- [x] **404 zone not found**: Invalid zone_id → 404
- [x] **404 slot not found**: Invalid slot_id → 404
- [x] **GET occupancy history**: Returns paginated history for slot

## End-to-End / Manual

- [ ] **MQTT broker test**: With real MQTT broker, publish occupancy → verify Lot slot updated (manual or CI with broker)
- [ ] **Socket.IO**: Dashboard receives slot_occupancy when REST or MQTT reports (manual)

## Test Data

- Lots with zones and slots created via existing helpers (createTestLot, createZone, createSlotStandalone)
- Auth: kiosk or admin middleware for authenticated requests

## Test Reporting & Coverage

- **Run:** `cd backend && npm test -- occupancy` (or `occupancyService occupancy.integration` for both files)
- **Run:** `cd backend && npm test -- occupancy --coverage` for coverage report
- **Test files:**
  - `backend/__tests__/occupancyService.test.js` — 10 unit tests
  - `backend/__tests__/occupancy.integration.test.js` — 8 integration tests
- Target: occupancyService.js, OccupancyController.js at 100% for new/changed branches

## Deferred

- **MQTT broker integration test**: Requires running MQTT broker; could add with docker-compose or skip in default CI
- **Socket.IO emit verification**: Unit test with mocked io.emit (optional; integration covers core flow)
