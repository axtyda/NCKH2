---
phase: testing
title: Testing Strategy - Guidance Improvements
description: Integration tests and acceptance criteria for Guidance endpoints and atomic assign-slot
---

# Testing Strategy — Guidance Improvements

## Test Coverage Goals
**What level of testing do we aim for?**

- **Integration tests**: 100% of Guidance endpoints (available-slots, assign-slot, route) ✓
- **Concurrency test**: Two concurrent assign-slot calls return different slots ✓
- **Regression**: Kiosk available-slots equivalent to Guidance for same filters ✓

## Unit Tests
**What individual components need testing?**

### slotAssignmentService
- [x] No slots available → returns null — `slotAssignmentService.test.js`
- [x] Slots available → returns assigned slot with reserved_until — `slotAssignmentService.test.js`
- [x] preferred_slot_type filters candidates correctly — `slotAssignmentService.test.js`
- [x] zone_id filter applied — `slotAssignmentService.test.js`
- [x] reserved_until expired slots treated as available — `slotAssignmentService.test.js`
- [x] Two concurrent assignSlot calls return different slots — `slotAssignmentService.concurrent.test.js`

### slotAvailability (lib)
- [x] Returns slots grouped by zone when groupByZone: true — `slotAvailability.test.js`
- [x] Returns flat array when groupByZone: false — `slotAvailability.test.js`
- [x] zone_id filter — `slotAvailability.test.js`
- [x] floor filter — `slotAvailability.test.js`
- [x] slot_type filter — `slotAvailability.test.js`
- [x] status undefined/null treated as available — `slotAvailability.test.js`
- [x] isOccupied true excluded — `slotAvailability.test.js`
- [x] reserved_until < now treated as available — `slotAvailability.test.js`

## Integration Tests
**How do we test component interactions?**

### guidance.integration.test.js

- [x] **GET available-slots** — 200, lot with zones/slots returns correct structure
- [x] **GET available-slots** — 404 when lot_id invalid
- [x] **GET available-slots** — query zone_id filters zones
- [x] **GET available-slots** — query floor filters zones
- [x] **GET available-slots** — query slot_type filters slots
- [x] **POST assign-slot** — 200 with assigned slot when available (includes reserved_until)
- [x] **POST assign-slot** — 200 with assigned: null when no slots
- [x] **POST assign-slot** — 404 when lot_id invalid
- [x] **POST assign-slot** — sequential calls return different slots (atomic reservation)
- [x] **GET route** — 200 with directions when slot_id valid
- [x] **GET route** — 400 when slot_id missing
- [x] **GET route** — 404 when lot not found
- [x] **GET route** — 404 when slot not in lot
- [ ] **Auth** — 401 when no/invalid token (deferred: tests use mock auth; real JWT tested manually)

### kiosk.availableSlots.integration.test.js

- [x] Returns 200 with flat slots
- [x] Returns 404 when kiosk not found
- [x] Filters by floor — same slots as Guidance
- [x] Filters by slot_type — same slots as Guidance

### Test Data
- Seed lot with 2 zones, 2+ slots per zone; mix slot_type (regular, disabled) — inline in test setup
- Mock auth middleware injects req.user (no real JWT in automated tests)

## Test Files Summary

| File | Type | Tests |
|------|------|-------|
| `__tests__/slotAvailability.test.js` | Unit | 16 (isSlotAvailable, getAvailableSlotsFromLot) |
| `__tests__/slotAssignmentService.test.js` | Unit | 9 (assignSlot, isSlotAvailable export, TTL) |
| `__tests__/slotAssignmentService.concurrent.test.js` | Unit | 1 (concurrent assignSlot) |
| `__tests__/guidance.integration.test.js` | Integration | 14 |
| `__tests__/kiosk.availableSlots.integration.test.js` | Integration | 4 |

## Test Reporting & Coverage
**How do we verify and communicate test results?**

- Run guidance tests: `npm test -- guidance.integration`
- Run all feature tests (use --runInBand to avoid DB isolation issues): `npm test -- --runInBand guidance slotAvailability slotAssignmentService kiosk.availableSlots`
- Coverage: `npm test -- --coverage` (run from backend/; reports for all files)
- Excluded: Auth 401 (requires real JWT flow; covered manually via Postman)

## Manual Testing
**What requires human validation?**

- Postman: Verify assign-slot response includes reserved_until
- Two browser tabs / Postman runners: Concurrent assign-slot, confirm different slots
- Kiosk available-slots with floor param returns expected results
