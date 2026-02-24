---
phase: planning
title: Project Planning & Task Breakdown - Floor Logic for Zone
description: Plan tasks to design and implement robust floor logic for zones
---

# Project Planning & Task Breakdown — Floor Logic for Zone

## Milestones
**What are the major checkpoints?**

- [ ] Milestone 1: Requirements and design for floor behavior across zones (upper and underground).
- [ ] Milestone 2: Backend implementation in `ZoneController` and helpers, with tests.
- [ ] Milestone 3: Documentation updates and integration testing with multi-floor scenarios.

## Task Breakdown
**What specific work needs to be done?**

### Phase 1: Foundation
- [ ] Task 1.1: Finalize requirements doc (`feature-floor-logic-for-zone`) including decision on auto-assignment vs suggestion-only.
- [ ] Task 1.2: Finalize design doc (`feature-floor-logic-for-zone`) including exact API contract for `POST /api/lots/:lot_id/zones` (fields `floor`, `floorIntent`), and policy for floor updates.
- [ ] Task 1.3: Review existing `ZoneController` and `Lot` schema to confirm all current uses of `floor`.

### Phase 2: Core Features
- [ ] Task 2.1: Implement a `resolveZoneFloor(lot, body)` helper (likely in `lotHelpers`) encapsulating floor resolution rules.
- [ ] Task 2.2: Wire `resolveZoneFloor` into `buildNewZone` / `createZone` so every new zone uses the unified floor logic.
- [ ] Task 2.3: Add input validation for `floor` and `floorIntent` in `ZoneController` (including rejection of invalid values).
- [ ] Task 2.4: Decide and implement behavior for concurrent zone creation targeting the same next floor (allow duplicates vs 409).
- [ ] Task 2.5: Optionally adjust `updateZone` behavior if we decide to allow or disallow floor updates explicitly.

### Phase 3: Integration & Polish
- [ ] Task 3.1: Add unit tests for `resolveZoneFloor` covering:
  - First zone default.
  - Auto-next-upper.
  - Auto-next-lower.
  - Explicit floor, including negative floors.
- [ ] Task 3.2: Add integration tests for `POST /api/lots/:lot_id/zones` in multi-floor scenarios (upper and underground).
- [ ] Task 3.3: Update documentation:
  - `knowledge-zone-controller.md` to describe new floor logic.
  - Any frontend/API docs that explain how clients should use `floor` and `floorIntent`.
- [ ] Task 3.4: Run manual tests via API client (e.g., Postman/curl) to verify behavior on a test lot with several floors.

## Dependencies
**What needs to happen in what order?**

- Requirements and design docs (Phase 1) should be stable before implementation work in Phase 2 starts.
- `resolveZoneFloor` helper must be implemented before wiring it into `createZone`.
- Tests in Phase 3 depend on the implementation from Phase 2.

External dependencies:

- None beyond existing MongoDB and Express server; optional coordination with frontend teams if they plan to send `floorIntent`.

## Timeline & Estimates
**When will things be done?**

- Phase 1 (requirements & design): ~0.5–1 day.
- Phase 2 (core backend changes + unit tests): ~1–2 days depending on concurrency behavior decisions.
- Phase 3 (integration tests, docs, manual testing): ~0.5–1 day.

## Risks & Mitigation
**What could go wrong?**

- **Risk:** Breaking existing clients that rely on default `floor = 1` behavior.
  - **Mitigation:** Keep default `floor = 1` when no `floor` and no `floorIntent` are provided.
- **Risk:** Confusing APIs if `floor` and `floorIntent` semantics are not clear.
  - **Mitigation:** Document the contract in both backend knowledge docs and any external API docs; enforce validation with helpful error messages.
- **Risk:** Race conditions when multiple zones are created concurrently for the same lot.
  - **Mitigation:** Reuse `saveLotWithRetry` and consider returning 409 on detected conflicts if “single zone per floor” is desired.

## Resources Needed
**What do we need to succeed?**

- Team members and roles
  - Backend engineer to implement and test the floor logic.
  - (Optional) Frontend engineer to adapt UI flows and request payloads.
- Tools and services
  - Existing Node.js/Express backend, MongoDB instance.
  - API client (Postman, curl) for manual verification.
- Documentation/knowledge
  - Existing knowledge docs: `knowledge-zone-controller.md`, `knowledge-lot-controller.md`, `knowledge-lot-zone-slots.md`.

