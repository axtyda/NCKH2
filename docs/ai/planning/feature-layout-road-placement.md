---
phase: planning
title: Project Planning & Task Breakdown - Layout Road Placement
description: Break down work for layoutData (road, wall, entry/exit), slot span, and zone layout editing
---

# Project Planning & Task Breakdown — Layout Road Placement

## Current State (last updated)

- **Documentation:** Requirements, design, implementation guide, and testing strategy are complete. Resolved decisions: slot span (`position` + `span`), entry/exit (2×2 in layoutData), PATCH layout endpoint, 1-based coordinates.
- **Implementation:** All phases complete. Postman and seed data updated (Task 4.2).
- **Next focus:** None; feature complete. Optional: extend wayfinding to use layoutData.
- **Scope/timeline:** No changes. Proceed with Phase 1 when ready.

## Milestones
**What are the major checkpoints?**

- [x] **Milestone 1: Data model and validation**
  - layoutData schema (road, wall, entry, exit); slot span; validation helpers.
- [x] **Milestone 2: Zone creation with full layout**
  - createZone accepts layoutData, slots with span, entry/exit; validates; stores.
- [x] **Milestone 3: Zone layout update API**
  - PATCH layout endpoint; zone size and layout editing.
- [x] **Milestone 4: Documentation and tests**
  - Knowledge docs; unit and integration tests.

## Task Breakdown
**What specific work needs to be done?**

### Phase 1: Foundation
- [x] **Task 1.1: Define layoutData schema and cell types** ✓
  - layoutData item: `{ row, column, type, span? }`; road/wall 1 cell; entry/exit 2×2 (4 cells).
  - Document coordinate convention (1-based).
- [x] **Task 1.2: Extend SlotSchema for span** ✓
  - Add optional `span: { rows?, cols? }`; default `{ rows: 1, cols: 2 }`.
  - `getSlotCells(slot)` helper returns 2 cells.
- [x] **Task 1.3: Add lotHelpers for layout validation** ✓
  - `validateLayoutData(layoutData, rows, cols)` — structure, type enum, bounds; entry/exit require span 2×2.
  - `validateEntryExit(layoutData)` — exactly one entry, one exit; each 2×2.
  - `getLayoutDataCells(item)` — 1 cell for road/wall, 4 for entry/exit.
  - `getSlotCells(slot)`, `layoutDataConflictsWithSlots(layoutData, slots)`, `slotsOverlap(slots)`.
  - Unit tests for all helpers.

### Phase 2: Zone Creation Integration
- [x] **Task 2.1: Extend buildNewZone for layoutData and slot span** ✓
  - Normalize layoutData; validate entry/exit.
  - Normalize slots with default span; validate slot cells vs layoutData and vs each other.
  - Store in mapLayout.
- [x] **Task 2.2: Integration tests for createZone** ✓
  - Happy path: layoutData (road, wall, entry, exit), slots with span.
  - Error: layoutData overlaps slot → 400.
  - Error: missing entry or exit → 400.
  - Error: invalid type, out of bounds → 400.
  - Backward compatibility: slots without span (default span).

### Phase 3: Zone Layout Update API
- [x] **Task 3.1: Add PATCH /zones/:zone_id/layout endpoint** ✓
  - Route in zoneRoutes; handler `updateZoneLayout` in ZoneController.
  - Body: row, column, layoutData, slots; full replacement with same validation as createZone.
  - Admin-only; saveLotWithRetry.
- [x] **Task 3.2: Integration tests for PATCH layout** ✓
  - Happy path: update size, layoutData, slots.
  - Validation errors (overlap, bad entry/exit) → 400.

### Phase 4: Documentation & Polish
- [x] **Task 4.1: Update knowledge docs** ✓
  - knowledge-lot-zone-slots: layoutData, slot span, entry/exit, PATCH layout.
  - knowledge-zone-controller: updateZoneLayout, createZone body shape.
- [x] **Task 4.2: Postman / seed data** ✓
  - Add PATCH layout request; add layoutData + span to createZone example.
  - Optional: seedDemoData with roads, walls, entry/exit, slot span.

## Dependencies
**What needs to happen in what order?**

- Task 1.1 → 1.2 → 1.3 (schema → slot span → helpers).
- Task 1.3 → 2.1 (helpers before controller).
- Task 2.1 → 2.2 (controller before integration tests).
- Task 2.1 → 3.1 (reuse validation in PATCH layout).

## Timeline & Estimates
**When will things be done?**

- Phase 1: ~1 day (schema, span, helpers, unit tests)
- Phase 2: ~0.5 day (buildNewZone, integration tests)
- Phase 3: ~0.5 day (PATCH layout, integration tests)
- Phase 4: ~0.25 day (docs, Postman, seed)

## Risks & Mitigation
**What could go wrong?**

- **Slot span breaking existing data:** Slots without span default to 2 cells; validate both cells free. Migration path for legacy 1-cell slots if needed.
- **Entry/exit on existing zones:** PATCH layout allows adding entry/exit; createZone requires them (or make optional with validation when present).

## Resources Needed
**What do we need to succeed?**

- ZoneController, lotHelpers, Lot model (knowledge-lot-zone-slots, knowledge-zone-controller).
- Auth: requireAdmin for createZone and PATCH layout.

## Task Status Summary

| Group | Tasks | Status |
|-------|-------|--------|
| **Done** | 1.1, 1.2, 1.3, 2.1, 2.2, 3.1, 3.2, 4.1, 4.2 | All tasks complete |
| **In progress** | None | — |
| **Blocked** | None | — |
| **Not started** | — | — |

**Next (optional):** Wayfinding use of layoutData; further Postman scenarios.
