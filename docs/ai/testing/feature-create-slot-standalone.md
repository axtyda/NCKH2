---
phase: testing
title: Testing Strategy - Create Slot Standalone
description: Testing approach, test cases, and quality assurance for standalone slot creation
---

# Testing Strategy — Create Slot Standalone

## Test Coverage Goals
**What level of testing do we aim for?**

- Unit test coverage target: **100% of new/changed backend code** (controller, helpers, and model logic related to slot creation).
- Integration tests covering:
  - Happy-path slot creation by an admin.
  - Error handling for invalid input, capacity violations, and layout conflicts.
  - Authorization failures (non-admin users).
- (Optional) End-to-end tests for the admin flow once a UI exists.

## Unit Tests
**What individual components need testing?**

**Files:** `__tests__/lotHelpers.createSlot.test.js`, `__tests__/ZoneController.createSlotStandalone.test.js`

### Controller / Handler (e.g., `createSlotStandalone`)
- [x] Test case 1: **Creates slot successfully for valid admin request**
  - Given valid payload (slotNumber, position), mocked Lot and saveLotWithRetry → returns `201` and created slot.
- [x] Test case 2: **Rejects non-admin user**
  - Covered in integration tests: app with `req.user.role === 'user'` → `403`.
- [x] Test case 3: **Rejects invalid payload**
  - Missing slotNumber, missing position, invalid slot_type → `400`. Capacity/conflict → `400` with reason.

### Helpers (e.g., in `lotHelpers.js`)
- [x] Test case 1: **`normalizeSlotPosition`** — accepts `{ row, column }` and `{ x, y }`, returns null for invalid.
- [x] Test case 2: **`canAddSlotToZone`** — capacity OK when under limit; `ok: false` when lot capacity reached or duplicate grid position.

### Models
- Slot position is covered by integration tests (slot created with position and returned in GET slots). No separate model test file.

## Integration Tests
**How do we test component interactions?**

**File:** `__tests__/createSlotStandalone.integration.test.js`. Uses admin middleware for success paths; separate app with user role for 403. Run with `--runInBand` when sharing DB with other integration tests.

- [x] Integration scenario 1: **Admin creates slot in valid zone**
  - POST `/api/lots/:lot_id/zones/:zone_id/slots` with slotNumber + position → 201; GET slots verifies slot in zone.
- [x] Integration scenario 2: **Create slot in non-existent lot or zone**
  - Invalid lot_id or zone_id → 404.
- [x] Integration scenario 3: **Capacity exceeded or grid conflict**
  - Capacity 1, create one slot then second → 400. Same position twice → 400.
- [x] Integration scenario 4: **Unauthorized user**
  - Request with `req.user.role === 'user'` → 403.

## End-to-End Tests
**What user flows need validation?**

- [ ] User flow 1: **Admin logs in and creates slot via UI (if available)**
  - From login → navigate to zone → create slot → see it rendered in layout.
- [ ] User flow 2: **Admin attempts invalid placement**
  - UI shows meaningful error when backend rejects placement.

## Test Data
**What data do we use for testing?**

- Seed data:
  - One or more **lots** with multiple **zones**.
  - Zones with varying capacity and existing slots to exercise layout and capacity checks.
- Fixtures/mocks:
  - Auth tokens for admin and non-admin users.
  - Reusable zone and slot payloads for tests.

## Test Reporting & Coverage
**How do we verify and communicate test results?**

- Run:
  - `cd backend && npm test`
  - `cd backend && npm test -- --coverage` for coverage reports.
- Ensure new/changed files related to slot creation reach **100% line/branch coverage** or document justified exceptions.
- Record any coverage gaps and rationale in this section if they remain.

## Manual Testing
**What requires human validation?**

- Verify that:
  - Admin can create a slot from whatever UI/API client you use in practice.
  - Errors are clear and actionable for invalid requests.
- If a visual layout is present:
  - Confirm new slots appear in the correct position in the layout.

## Performance Testing
**How do we validate performance?**

- Optional targeted checks:
  - Create a large number of slots within a zone and ensure:
    - Slot creation remains responsive.
    - Conflict detection does not noticeably degrade.

## Bug Tracking
**How do we manage issues?**

- Log issues found during testing in your normal issue tracker.
- For each bug:
  - Capture steps to reproduce, expected vs actual behavior, and environment.
  - Add or extend automated tests to prevent regressions where appropriate.

