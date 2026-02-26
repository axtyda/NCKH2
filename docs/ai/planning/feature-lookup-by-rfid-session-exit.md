---
phase: planning
title: Lookup-by-RFID API for Session Exit – Planning
description: Task breakdown and milestones for implementing RFID-based session lookup at exit
---

# Project Planning & Task Breakdown

## Progress Summary (last updated)

**Current state:** Backend implementation complete. `lookupByRfid` handler and `GET /lookup-by-rfid` route are in place; integration and unit tests added and passing; Postman requests (8b–8d) in place. User projection hardening (Task 4.1) done: `attachUserAndLotToSessions` now uses `USER_SAFE_SELECT` to exclude `password` when attaching users to session list/lookup responses; regression assertion added in `SessionLookupByRfid.integration.test.js`.

**Risks/blockers:** None. Remaining Phase 4 work is optional (Task 4.3 audit logging).

**Upcoming focus:** Optionally implement Task 4.3 (audit logging for RFID lookup scans) and consider E2E flows for guest/member/lost-card scenarios.

---

## Milestones
**What are the major checkpoints?**

- [x] Milestone 1: Requirements and design docs finalized (`feature-lookup-by-rfid-session-exit`)
- [x] Milestone 2: Backend endpoint implemented and unit-tested
- [x] Milestone 3: Integration tests and manual Postman flows verified (guest + member + edge cases)

## Task Breakdown
**What specific work needs to be done?**

### Phase 1: Foundation
- [x] Task 1.1: Review existing `SessionService.resolveUserFromRfid` and `SessionController.lookupByPlate` to align patterns.
- [x] Task 1.2: Decide final response semantics for “no ongoing session” vs “unknown RFID” (200 with empty list vs 404/400) and capture in requirements/design docs.

### Phase 2: Core Features
- [x] Task 2.1: Add `lookupByRfid` handler to `SessionController.js` (done).
- [x] Task 2.2: Wire `GET /api/sessions/lookup-by-rfid` in `SessionRoutes.js` (done).
- [x] Task 2.3: Update `knowledge-session-controller.md` (done).

### Phase 3: Integration & Polish
- [x] Task 3.1: Postman requests 8b–8d added (guest with session, fresh card, unknown RFID).
- [x] Task 3.2: Unit tests in `SessionController.lookupByRfid.test.js` (missing/empty rfid, unknown RFID, valid RFID no sessions).
- [x] Task 3.3: Integration tests in `SessionLookupByRfid.integration.test.js` (guest flow, lot_id filter, 400 for unknown).
- [x] Task 3.4: No changes to `.env.example` or seed scripts; existing seedDemoData suffices.
- [x] Task 3.5: Add integration test for **member RFID** with ongoing session (member user + `rfid_cards` + active membership + Session) — implemented in `SessionLookupByRfid.integration.test.js`.

### Phase 4: Security Hardening & Follow-ups
- [x] Task 4.1: Restrict user projection in `attachUserAndLotToSessions` (e.g. exclude `password` and other sensitive fields) and verify that `lookupByRfid` and related session list endpoints only return safe user fields.
- [x] Task 4.2: Add direct unit tests for `SessionService.resolveUserFromRfid` (guest card with configured `DEFAULT_GUEST_USER_ID`, active member RFID, unknown/inactive RFID) to complement existing integration tests.
- [ ] Task 4.3 (optional): Design and implement audit logging for RFID lookup scans (who/when/what/result) following existing structured logging patterns.

## Updated Task List (reconciled)

| Status | Task | Note |
|--------|------|------|
| **Done** | Task 1.1 | Patterns reviewed via knowledge-session-controller and design. |
| **Done** | Task 1.2 | Semantics decided: 200 + empty `data` for valid RFID with no session; 400 for unknown RFID; captured in requirements and design. |
| **Done** | Milestone 1 | Requirements and design finalized. |
| **Done** | Task 2.1 | `lookupByRfid` handler implemented in `SessionController.js`. |
| **Done** | Task 2.2 | `GET /lookup-by-rfid` wired in `SessionRoutes.js` before `/:session_id`. |
| **Done** | Task 2.3 | `knowledge-session-controller.md` updated with lookupByRfid handler and route. |
| **Done** | Task 3.1 | Postman 8b–8d in session-controller-manual-tests collection. |
| **Done** | Task 3.2 | Unit tests in SessionController.lookupByRfid.test.js. |
| **Done** | Task 3.3 | Integration tests in SessionLookupByRfid.integration.test.js. |
| **Done** | Task 3.4 | No changes needed; seedDemoData already provides demo RFIDs. |
| **Done** | Task 3.5 | Member RFID integration test in SessionLookupByRfid.integration.test.js (member user + rfid_cards + active membership + Session). |
| **Done** | Task 4.1 | `USER_SAFE_SELECT = '-password'` in SessionController; User.find in attachUserAndLotToSessions uses it; integration test asserts no password on attached user. |
| **Done** | Task 4.2 | Added focused unit tests in `SessionService.test.js` for guest + DEFAULT_GUEST_USER_ID, active member RFID, and unknown RFID error behavior. |
| **Todo** | Task 4.3 | Optional audit logging for RFID lookup scans once core hardening and service tests are complete. |

**Blocked:** None.  
**Newly discovered:** Task 4.1–4.3 added based on code review of lookup-by-RFID implementation (user projection hardening, service-level tests, and optional audit logging).

## Dependencies
**What needs to happen in what order?**

- Task 2.1 depends on Task 1.1 (understanding existing patterns).
- Task 2.2 depends on Task 2.1 (handler name signature).
- Task 3.2 and 3.3 depend on core implementation (Task 2.1/2.2) being in place.
- Postman/manual flows (Task 3.1) depend on seed data (existing `seedDemoData.js`) and endpoint being implemented.

## Timeline & Estimates
**When will things be done?**

- Phase 1 (Foundation): ~0.5 day.
- Phase 2 (Core Features): ~1 day.
- Phase 3 (Integration & Polish): ~1 day (including tests and manual verification).

## Risks & Mitigation
**What could go wrong?**

- **Risk:** Ambiguous matches due to `DEFAULT_GUEST_USER_ID` sharing multiple sessions.
  - **Mitigation:** Return an array of matches with clear fields (lot_id, plate, start_time), and require UI to disambiguate.
- **Risk:** Behavior mismatch between this endpoint and `resolveUserFromRfid` error semantics.
  - **Mitigation:** Add explicit unit tests for `resolveUserFromRfid` error paths in the context of this endpoint.
- **Risk:** Route ordering bug where `lookup-by-rfid` is accidentally shadowed by `/:session_id`.
  - **Mitigation:** Add a test asserting that `GET /api/sessions/lookup-by-rfid` reaches the correct handler.
- **Risk:** Sensitive user fields (e.g. password hashes) exposed in session responses when `attachUserAndLotToSessions` attaches full `User` documents.
  - **Mitigation:** Update `attachUserAndLotToSessions` to use a safe projection (excluding sensitive fields) and add regression tests around lookup-by-RFID and other session list endpoints.

## Next Steps (optional)

- Implement Task 4.1 (user projection hardening) and re-run unit/integration tests for lookup-by-RFID and related endpoints.
- Implement Task 4.2 (direct `resolveUserFromRfid` unit tests) to strengthen coverage around guest/member/unknown behaviors.
- Consider **audit logging** for RFID lookup scans (Task 4.3, per requirements open item).

## Resources Needed
**What do we need to succeed?**

- Backend engineer familiar with `SessionController`, `SessionService`, and routing.
- Existing MongoDB test environment and seeding scripts (`seedAdmin.js`, `seedDemoData.js`).
- Postman or similar tool for manual verification.
- CI environment capable of running backend tests (unit + integration).

