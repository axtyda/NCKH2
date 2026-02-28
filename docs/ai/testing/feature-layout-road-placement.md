---
phase: testing
title: Testing Strategy - Layout Road Placement
description: Testing approach for layoutData (road, wall, entry/exit), slot span, and zone layout editing
---

# Testing Strategy — Layout Road Placement

## Test Coverage Goals
**What level of testing do we aim for?**

- Unit test coverage: **100%** of new helpers and new branches in buildNewZone and updateZoneLayout.
- Integration tests: createZone and PATCH layout (happy path, validation errors).
- No E2E in v1 (backend-only).

## Unit Tests
**What individual components need testing?**

### lotHelpers layout validation
- [ ] **validateLayoutData** — empty array → valid (when entry/exit not required)
- [ ] **validateLayoutData** — valid items (road, wall, entry, exit) → valid
- [ ] **validateLayoutData** — missing row/column/type → invalid
- [ ] **validateLayoutData** — invalid type → invalid
- [ ] **validateLayoutData** — out-of-bounds → invalid
- [ ] **validateEntryExit** — exactly one entry, one exit, each 2×2 → valid
- [ ] **validateEntryExit** — zero/multiple entry or exit → invalid
- [ ] **validateEntryExit** — entry/exit without span 2×2 → invalid
- [ ] **getLayoutDataCells** — road item → 1 cell
- [ ] **getLayoutDataCells** — entry/exit item with span 2×2 → 4 cells
- [ ] **getSlotCells** — slot with span {1,2} → 2 cells horizontal
- [ ] **getSlotCells** — slot with span {2,1} → 2 cells vertical
- [ ] **getSlotCells** — slot without span → default 2 cells
- [ ] **layoutDataConflictsWithSlots** — no overlap → false
- [ ] **layoutDataConflictsWithSlots** — layoutData overlaps slot cell → true
- [ ] **slotsOverlap** — no overlap → false
- [ ] **slotsOverlap** — two slots share cell → true

### ZoneController
- [ ] **buildNewZone** — valid layoutData + slots with span + entry/exit → 201
- [ ] **buildNewZone** — layoutData overlaps slot → 400
- [ ] **buildNewZone** — missing entry or exit → 400
- [ ] **buildNewZone** — slots overlap → 400
- [ ] **updateZoneLayout** — valid replacement → 200
- [ ] **updateZoneLayout** — invalid layout → 400

## Integration Tests
**How do we test component interactions?**

- [ ] **createZone:** POST with layoutData (road, wall, entry, exit), slots with span; GET zone returns full mapLayout
- [ ] **createZone:** layoutData cell overlaps slot → 400
- [ ] **createZone:** two entries or no exit → 400
- [ ] **createZone:** slots overlap → 400
- [ ] **PATCH layout:** Update mapLayout; GET zone returns updated layout
- [ ] **PATCH layout:** Invalid layout (overlap, bad entry/exit) → 400
- [ ] **Backward compatibility:** createZone without layoutData, slots without span → works with defaults

## Test Data
**What data do we use for testing?**

- Lots and zones from seed or test helpers.
- layoutData: roads, walls, entry, exit; invalid (overlap, bad count).
- Slots: with span {1,2}, {2,1}; overlapping pairs.
- Coordinate bounds (1-based) for out-of-bounds checks.

## Test Reporting & Coverage
**How do we verify and communicate test results?**

- `cd backend && npm test`
- `npm test -- --coverage` — new code at 100%
- Document justified coverage gaps

## Manual Testing
**What requires human validation?**

- Postman: createZone with layoutData, slots with span, entry/exit; PATCH layout.
- GET zone: verify layoutData and slot span in response.
