---
phase: testing
title: Testing Strategy
description: Define testing approach, test cases, and quality assurance
---

# Testing Strategy — Mobile Parking Map

## Test Coverage Goals
**What level of testing do we aim for?**

- Unit and integration tests for backend endpoints as they are used by the mobile app.
- UI and integration tests for the mobile lot list and lot detail screens.
- Basic end-to-end tests for fetching and displaying lots and slot status.

**Current status:** All mobile API helper unit tests (parking.ts) are implemented. UI component tests and E2E scenarios below are deferred; manual testing covers list/detail, refresh, and error/empty states.

## Unit Tests
**What individual components need testing?**

### Backend controllers/services
- [ ] Test case 1: `GET /api/lots` returns expected lot list and supports pagination.
- [ ] Test case 2: `GET /api/lots/:lot_id` returns correct lot or 404 for invalid ID.
- [ ] Test case 3: `GET /api/lots/:lot_id/zones` returns zones and slots for the lot.
- [ ] Test case 4: `GET /api/lots/:lot_id/zones/:zone_id/slots/:slot_id/occupancy` returns history filtered by lot/zone/slot and respects `limit`.

### Mobile API helpers (`mobile-app/api/parking.ts`)
- [x] Test case 1: `getLotAvailabilityLabel` correctly classifies occupancy levels, preferring slot-based ratios when provided and falling back to `ongoing_count/capacity` when not.
- [x] Test case 2: `isSlotAvailable` mirrors backend availability logic (occupied vs available vs reserved with/without `reserved_until`).
- [x] Test case 3: `computeZoneAvailability` and `groupZonesByFloor` correctly aggregate free/total slots by zone and floor.
- [x] Test case 4: Caching helpers (`loadCachedLots`/`persistLotsCache`, `loadCachedLotZones`/`persistLotZonesCache`) correctly read/write SecureStore and handle missing/invalid data.
- [x] Test case 5: Network helpers (`getLots`, `getLotZones`) call `authorizedFetch` with expected paths and handle missing `data` fields by returning empty arrays.

### Mobile components
- [ ] Test case 1: Map/List component renders list of lots from mocked API and shows slot-based `<available>/<total> slots free` when layout data is present (falls back to session-based text otherwise).
- [ ] Test case 2: Lot detail component renders floors, zones, and slot grid correctly with mocked data, including per-zone `<available>/<total> free`.
- [ ] Test case 3: Stale indicator and "slot status from sensors" hints are shown when last-updated exceeds the configured threshold.

## Integration Tests
**How do we test component interactions?**

- [ ] Integration scenario 1: Mobile client calls backend to fetch lots, renders results, and handles error responses.
- [ ] Integration scenario 2: Mobile client calls lot detail and occupancy endpoints, and displays aggregated availability correctly.
- [ ] API endpoint tests: verify performance and correct behavior with typical numbers of lots and slots.

## End-to-End Tests
**What user flows need validation?**

- [ ] User flow 1: User opens app, sees list of lots, and selects one to view details.
- [ ] User flow 2: User pulls to refresh or triggers reload and sees updated availability.
- [ ] Critical path testing: Behavior when network is offline (cached data + error messaging).

## Test Data
**What data do we use for testing?**

- Seed multiple lots with different capacities and occupancy levels.
- Include a variety of zones and slots (e.g. small and large layouts).
- Create occupancy history that represents free, occupied, and recently changed slots.

## Test Reporting & Coverage
**How do we verify and communicate test results?**

- Run backend tests with coverage to ensure lot/zone/occupancy code paths exercised by mobile are covered.
- Capture screenshots or videos of mobile flows during manual or automated E2E runs.

## Manual Testing
**What requires human validation?**

- Visual clarity of lot list and lot detail layouts on different device sizes.
- Responsiveness and scroll behavior when many lots/zones/slots exist.
- UX around error states, empty states, and offline mode.

## Performance Testing
**How do we validate performance?**

- Basic load testing for `GET /api/lots` and `GET /api/lots/:lot_id/zones` under concurrent requests.
- Manual checks of mobile UI responsiveness when rendering larger numbers of slots.

## Bug Tracking
**How do we manage issues?**

- Track layout and data consistency bugs with clear references to example lots/zones/slots.
- Re-test key user flows after fixes to avoid regressions.

