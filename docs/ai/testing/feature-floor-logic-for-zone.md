---

## phase: testing
title: Testing Strategy - Floor Logic for Zone
description: Testing multi-floor zone floor logic, including upper and underground floors

# Testing Strategy — Floor Logic for Zone

## Test Coverage Goals

**What level of testing do we aim for?**

- Unit test coverage target: **100% of new floor logic code**, especially the `resolveZoneFloor` helper and any validation paths.
- Integration tests for:
  - `POST /api/lots/:lot_id/zones` with various floor and intent combinations.
  - Edge cases around concurrent zone creation for the same lot.
- End-to-end tests (manual or automated) for key admin workflows configuring multi-floor lots.

## Unit Tests

**What individual components need testing?**

### `resolveZoneFloor` helper

- [x] Test case 1: Returns explicit `body.floor` when provided and valid, regardless of `floorIntent` or existing zones.
- [x] Test case 2: No existing zones, no `floor`, no `floorIntent` → defaults to `1`.
- [x] Test case 3: Existing zones on floors `[1, 2, 3]`, no `floor`, `floorIntent = "auto-next-upper"` → returns `4`.
- [x] Test case 4: Existing zones on floors `[-2, -1, 0]`, no `floor`, `floorIntent = "auto-next-lower"` → returns `-3`.
- [x] Test case 5: Existing zones on floors `[1, 3]`, no `floor`, `floorIntent = "auto-next-upper"` → returns `4` (does not fill gaps).
- [x] Test case 6: Existing negative floors (e.g. `[-1, -2]`), no `floor`, `floorIntent = "auto-next-lower"` → returns `minFloor - 1`.
- [x] Test case 7: Invalid `floorIntent` is rejected by controller validation (see createZone validation tests).

### Request validation in `ZoneController.createZone`

- [x] Test case 1: `floor` is non-numeric string → 400 with clear error.
- [x] Test case 2: `floorIntent` not in allowed set → 400 with clear error.
- [x] Test case 3: Valid `floor` and `floorIntent` → proceeds to Lot lookup (post-validation path).

## Integration Tests

**How do we test component interactions?**

- [x] Integration scenario 1: Create first zone in a lot without `floor` or `floorIntent` → zone saved with `floor = 1`.
- [x] Integration scenario 2: Create zones with `floorIntent = "auto-next-upper"` repeatedly → floors increase monotonically (e.g., 1,2,3...).
- [x] Integration scenario 3: Create zones with `floorIntent = "auto-next-lower"` from baseline floor (e.g., -1,-2,-3...).
- [x] Integration scenario 4: Explicit negative floor (e.g., `floor = -2`) is preserved exactly.
- [x] Integration scenario 5: Repeated auto-next-upper calls for the same lot produce increasing floors (current sequential behavior; true concurrency behavior managed by saveLotWithRetry and covered separately).

## End-to-End Tests

**What user flows need validation?**

- [ ] User flow 1: Admin configures a new multi-floor lot by creating zones on floors 1, 2, 3 and confirms that floor numbers are correct via API and UI.
- [ ] User flow 2: Admin configures underground floors (e.g., B2, B1 mapped to -2, -1) and confirms that data is correct and usable by client UI.
- [ ] Critical path: Lot with a mix of upper and underground zones still behaves correctly in any dependent features (e.g., occupancy, reporting that groups by floor).

---

### Test Run Summary (2026-02-24)

- **Unit tests:** Implemented Jest tests for `resolveZoneFloor`, covering all primary behaviors (explicit floor, defaults, auto-next-upper, auto-next-lower for positive and negative floors). All current unit tests pass.
- **Integration tests:** Implemented supertest-based tests for `POST /api/lots/:lot_id/zones` covering default floor, auto-next-upper, and auto-next-lower (no floors and positive-only floors, plus extension of existing negative floors). All current integration tests pass.
- **Pending:** Request-validation unit tests, explicit negative-floor integration scenario, and end-to-end UI/API flows remain to be implemented.

## Test Data

**What data do we use for testing?**

- Seed at least one **test lot** via `LotController` or seed scripts.
- For integration tests, use a dedicated test database or collection and clean up between runs.
- Consider fixtures for:
  - A lot with existing single-floor zones.
  - A lot already using multiple floors.

## Test Reporting & Coverage

**How do we verify and communicate test results?**

- Use existing test commands (e.g., `npm test` or project-specific scripts) with coverage reporting.
- Ensure new files/functions related to floor logic meet coverage targets and document any intentional gaps.

## Manual Testing

**What requires human validation?**

- Manual verification using **Postman** (preferred over curl) to:
  - Create zones with and without `floor` and `floorIntent`.
  - Inspect resulting data via `GET /api/lots/:lot_id/zones`.
- Optional: use curl only for quick smoke checks if Postman is unavailable.
- Manual checks in any UI (if available) to validate that floors are displayed and sorted correctly.

## Performance Testing

**How do we validate performance?**

- For typical lot sizes (tens to low hundreds of zones), confirm that floor computation and zone creation latency is acceptable.

## Bug Tracking

**How do we manage issues?**

- Log any discovered floor-related bugs with:
  - Exact request payload.
  - Existing lot/zone state.
  - Expected vs actual floor behavior.
- Add regression tests for any fixed bugs around floor logic.

