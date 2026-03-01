---
phase: planning
title: Project Planning & Task Breakdown - Guidance Improvements
description: Task breakdown for tests, atomic assign-slot, and shared available-slots logic
---

# Project Planning & Task Breakdown — Guidance Improvements

## Milestones
**What are the major checkpoints?**

- [x] **Milestone 1**: Guidance integration tests passing
- [x] **Milestone 2**: Atomic assign-slot with reservation (Lot slot update)
- [x] **Milestone 3**: Shared available-slots helper; Kiosk aligned

## Task Breakdown
**What specific work needs to be done?**

### Phase 1: Foundation (Tests)
- [x] **Task 1.1**: Create `__tests__/guidance.integration.test.js` with:
  - `GET /api/guidance/lots/:lot_id/available-slots` — 200 with zones/slots, filters (zone_id, slot_type, floor), 404 lot
  - `POST /api/guidance/lots/:lot_id/assign-slot` — 200 with assigned slot, 200 with null when no slots, 404 lot
  - `GET /api/guidance/lots/:lot_id/route?slot_id=...` — 200 with directions, 400 missing slot_id, 404 lot/slot
- [x] **Task 1.2**: Seed test lot with zones/slots; use JWT from admin login for requests
- [x] **Task 1.3**: Run tests; fix any failures (baseline before behavior changes)

### Phase 2: Atomic assign-slot
- [x] **Task 2.1**: Extend Lot SlotSchema: add `reserved_until` (Date), `reserved_session_id` (String, optional)
- [x] **Task 2.2**: Implement `slotAssignmentService.js`:
  - `assignSlot(lot_id, options)` → find candidates (available or reserved with expired TTL; !isOccupied), apply preferred_slot_type + load balancing, pick slot
  - **Conditional update**: `Lot.updateOne` with arrayFilters (slot must still be available). If `modifiedCount === 0`, retry with next candidate. Return assigned or null
  - Use `RESERVATION_TTL_MINUTES` (env, default 10)
- [x] **Task 2.3**: Update GuidanceController `assignSlot` to call service; include `reserved_until` in response
- [x] **Task 2.4**: Update `getAvailableSlots` and `assignSlot` to treat `reserved_until < now` as available
- [x] **Task 2.5**: Add integration test: two concurrent assign-slot calls return different slots

### Phase 3: Shared logic & alignment
- [x] **Task 3.1**: Create `lib/slotAvailability.js`: `getAvailableSlotsFromLot(lot, filters, options)` with:
  - Filters: zone_id, slot_type, floor
  - **Availability**: slot available if `!isOccupied` AND (`status === "available"` OR (`status === "reserved"` AND `reserved_until < now`)); treat status undefined/null as available
  - options.groupByZone: true → Guidance shape; false → flat slots (Kiosk)
- [x] **Task 3.2**: Refactor GuidanceController `getAvailableSlots` to use slotAvailability
- [x] **Task 3.3**: Refactor KioskController `getAvailableSlots` to use slotAvailability; add floor query support
- [x] **Task 3.4**: Add Kiosk available-slots test if missing; ensure Guidance and Kiosk return equivalent data for same filters

## Dependencies
**What needs to happen in what order?**

- Task 1.x (tests) can run in parallel with 2.x if desired; recommend 1.x first to establish baseline.
- Task 2.x depends on 1.1–1.3 for test harness.
- Task 3.x depends on 2.x completion (or can be done in parallel with 2.2–2.4).

## Timeline & Estimates
**When will things be done?**

| Phase | Effort | Notes |
|-------|--------|-------|
| Phase 1 (Tests) | 2–3 hrs | Setup, fixtures, 3 endpoints |
| Phase 2 (Atomic) | 3–4 hrs | Schema, service, controller, concurrency test |
| Phase 3 (Shared) | 2–3 hrs | Extract helper, refactor both controllers |
| **Total** | **~8–10 hrs** | Single developer |

## Risks & Mitigation
**What could go wrong?**

| Risk | Mitigation |
|------|------------|
| Lot schema change breaks existing data | reserved_until optional; backward compatible |
| Concurrent assign-slot race | Conditional updateOne + retry with next candidate on 0 modified; test with Promise.all |
| Kiosk clients rely on flat shape | slotAvailability returns flat when groupByZone=false; no API change |
| Reservation never released | reserved_until TTL; document manual override if needed |

## Resources Needed
**What do we need to succeed?**

- Existing: Lot model, lotHelpers, lotConcurrency.slotArrayFilters, OccupancyController, auth
- New: slotAssignmentService, slotAvailability (lib)
- Env: `RESERVATION_TTL_MINUTES` (optional, default 10)

---

## Status Summary
*Last updated: after full implementation*

**Progress**: All phases complete. Guidance integration tests pass; atomic assign-slot with Lot slot reservation; shared slotAvailability used by Guidance and Kiosk; Kiosk available-slots tests verify equivalence.

**Completed**:
- Phase 1: `guidance.integration.test.js` (14 tests), `slotAssignmentService.concurrent.test.js`
- Phase 2: Lot SlotSchema extended, slotAssignmentService, GuidanceController uses service, reserved_until in response, sequential assign-slot test
- Phase 3: `lib/slotAvailability.js`, both controllers refactored, `kiosk.availableSlots.integration.test.js` (4 tests)

**Risky areas**: Concurrent assign-slot at HTTP level may serialize (express/supertest); service-level concurrent test validates atomic behavior.
