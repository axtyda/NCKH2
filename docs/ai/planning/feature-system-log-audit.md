---
phase: planning
title: Project Planning & Task Breakdown
description: Implement server-side system log audit for admin actions
feature: system-log-audit
---

# Planning: System Log Audit (Server-Side)

## Current State Summary
*(Last updated: 2025-02-28)*

**All implementation and test tasks done:** audit helper, all controllers wired, unit + integration tests added. Code review follow-up: requireAdmin on user/lot/device CRUD routes; audit added for grantMembership, assignRfid, pairDeviceToTarget. Zone create/update/delete remain authenticate-only (requireAdmin not added due to integration test constraints). Optional: Task 1.3 (target enum).

## Milestones
**What are the major checkpoints?**

- [x] **M1:** Policy and helper — Audit policy documented; `auditLog.record(req, type, target, oldValue, newValue)` implemented and unit-tested.
- [x] **M2:** First controller wired — At least one admin controller (e.g. User or Lot) creates a system log entry on create/update/delete success.
- [x] **M3:** Full coverage — All in-scope admin mutations (user, lot, zone, slot, device, admin, membership, config, session override) call the audit helper; tests updated/added.
- [x] **M4:** Docs and review — Implementation and testing docs updated; optional target enum and redaction rules documented; design/requirements reviewed.

## Task Breakdown
**What specific work needs to be done?**

### Phase 1: Foundation
- [x] **Task 1.1:** Document audit policy in `docs/ai/requirements/feature-system-log-audit.md` (targets: user, lot, zone, slot, device, admin, membership, config, session; types: create, update, delete) and payload rules (oldValue/newValue, no secrets).
- [x] **Task 1.2:** Add `lib/auditLog.js` (or `services/auditLog.js`): `record(req, type, target, oldValue, newValue)` — resolve admin_id from `req.user`, ip from `req.ip`, redact sensitive keys, call `SystemLog.create`. Swallow and log errors so main request is not failed.
- [ ] **Task 1.3:** (Optional) Add enum for `action.target` in SystemLog schema and validate in helper; document allowed targets.

### Phase 2: Core Features (wire controllers)
- [x] **Task 2.1:** Wire UserController — After successful createUser, updateUser, deleteUser (or equivalent), call `auditLog.record` with appropriate type and target `user`, passing safe old/new payloads.
- [x] **Task 2.2:** Wire LotController, ZoneController, slot-related handlers — create/update/delete lot, zone, slot(s) → audit with target `lot`, `zone`, `slot`.
- [x] **Task 2.3:** Wire DeviceController, adminController — device and admin CRUD → audit with target `device`, `admin`; ensure password/token never in oldValue/newValue.
- [x] **Task 2.4:** Wire membership and config — membership plan CRUD and config PATCH → audit with target `membership`, `config`.
- [x] **Task 2.5:** Wire SessionController — exit-override (and any manual completion) → audit with target `session` and minimal old/new (e.g. session_id, status).

### Phase 3: Integration & Polish
- [x] **Task 3.1:** Add/update unit tests for `auditLog.record` (success, redaction, error does not throw to caller). Add integration tests that perform an admin mutation and assert a SystemLog entry exists with correct type, target, admin_id, ip.
- [x] **Task 3.2:** Update `docs/ai/implementation/feature-system-log-audit.md` with entry points and patterns; update `docs/ai/testing/feature-system-log-audit.md` with test cases and coverage notes. Run `/review-requirements` and `/review-design` on the feature docs.

## Dependencies
**What needs to happen in what order?**

- Task 1.1 before 1.2 (policy defines payload rules and targets). Task 1.2 before any controller wiring. Controllers can be wired in parallel after 1.2. Tests (3.1) can start after 1.2 and extend as each controller is wired.
- **External:** Existing JWT auth and `req.user`/`req.ip` must be available on admin routes (already in place).

## Timeline & Estimates
**When will things be done?**

- Phase 1: ~0.5–1 day (policy + helper + optional enum). Phase 2: ~1–2 days (all controllers). Phase 3: ~0.5 day (tests + docs). Total roughly 2–3.5 days depending on optional enum and number of controllers.

## Risks & Mitigation
**What could go wrong?**

- **Risk:** Audit write adds noticeable latency. **Mitigation:** Single insert; catch errors so only success path is awaited; consider async fire-and-forget if needed.
- **Risk:** Accidentally logging secrets. **Mitigation:** Central redaction in helper (allowlist of keys to strip per target or globally: password, token, secret, apiKey, etc.).
- **Risk:** Missing a controller. **Mitigation:** Checklist in implementation doc; code search for admin create/update/delete handlers.

## Resources Needed
**What do we need to succeed?**

- Access to existing SystemLog model and routes; auth middleware (already present). Knowledge of each admin controller’s response shape and where to get “previous” state for updates/deletes (e.g. from findById before update).

---

## Done
| Task | Note |
|------|------|
| 1.1 | Policy documented in requirements (targets, types, payload rules, no secrets) |
| 1.2 | auditLog.record implemented in lib/auditLog.js with redaction and best-effort error handling |
| 2.1 | UserController wired: auditLog.record after createUser, updateUserByUID, deleteUserByUID |
| 2.2 | LotController, ZoneController, slot handlers wired: create/update/delete lot, zone, slot → audit |
| 2.3 | DeviceController, adminController wired: create/update/delete device, admin → audit |
| 2.4 | MembershipController, ConfigController wired: membership CRUD + config PATCH → audit |
| 2.5 | SessionController exitOverride wired: audit with target session, minimal old/new (session_id, status) |
| 3.1 | Unit tests (auditLog.test.js) + integration tests (auditLog.integration.test.js) for create/update/delete user → SystemLog |
| 3.2 | Implementation and testing docs created and filled; review-requirements and review-design run with suggestions applied |
| M4 | Full docs-and-review milestone complete |
| Code review | requireAdmin on user/lot/device CRUD; audit for grantMembership, assignRfid, pairDeviceToTarget |

## In Progress
| Task | Note |
|------|------|
| — | None |

## Blocked
| Task | Blocker |
|------|---------|
| — | None |

## Next 2–3 Actionable Tasks
1. **Task 1.3** — (Optional) Add enum for `action.target` in SystemLog schema.
2. Phase 6–8: Check implementation, code review as needed.
