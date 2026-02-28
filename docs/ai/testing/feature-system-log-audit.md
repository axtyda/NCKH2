---
phase: testing
title: Testing Strategy
description: Tests for server-side system log audit
feature: system-log-audit
---

# Testing: System Log Audit (Server-Side)

## Test Coverage Goals
**What level of testing do we aim for?**

- Unit tests for `auditLog.record`: success path, redaction of sensitive fields, error path (SystemLog.create fails → error logged, no throw). Target 100% of the new helper.
- Integration tests: at least one admin mutation (e.g. create user or update lot) triggers a SystemLog entry with correct type, target, admin_id, ip, and non-sensitive oldValue/newValue. Optional: one test per target (user, lot, etc.) or a representative subset.
- Existing SystemLog API tests (e.g. create/get list/get by id with admin JWT) continue to pass; new entries created by the helper are visible via GET all / get by id.

## Unit Tests
**What individual components need testing?**

### auditLog.record
- [x] **Success:** record(req, 'create', 'user', null, { user_id: 'U1', user_name: 'x' }) creates one SystemLog with action.type create, action.target user, admin_id and ip from req, newValue containing the payload.
- [x] **Redaction:** oldValue or newValue containing `password`, `token`, or other sensitive keys are stored without those keys (or with redacted placeholders).
- [x] **Error handling:** When SystemLog.create throws, record catches, logs error, and does not throw (caller is not affected).
- [ ] **Optional:** When target enum is present, passing an invalid target results in validation error from Mongoose (or helper returns without creating); valid targets succeed.

## Integration Tests
**How do we test component interactions?**

- [x] **Admin creates user:** POST (with admin JWT) to create user → 201 → GET /SystemLog/getAllSystemLog (admin JWT) returns at least one log with action.type 'create', action.target 'user', admin_id matching JWT, and newValue containing safe user fields (no password).
- [x] **Admin updates user:** PUT to update user (admin JWT) → 200 → list system logs → entry has type 'update', target 'user', oldValue/newValue (no password).
- [x] **Admin delete:** DELETE user (admin JWT) → success → system log entry with type 'delete', target 'user', oldValue with identity, newValue null.
- [ ] **Admin updates lot:** PUT to update lot (admin JWT) → 200 → list system logs → latest entry has type 'update', target 'lot'. (Representative; user tests cover pattern.)
- [ ] **Audit failure does not fail request:** If SystemLog.create is mocked to throw, the main mutation still returns 200/201 and the error is only logged (test via spy on logger.error and assert response success).

## Test Data
**What data do we use for testing?**

- Use existing test admin JWT and seed data where applicable. Create minimal user/lot/etc. in tests for mutation then assert SystemLog. No need to seed SystemLog beforehand for these tests; optionally clear or filter by createdAt to avoid flakiness.

**Auth for integration tests:** User create/update/delete routes require `requireAdmin`. Tests must set `req.user = { id, role: 'admin' }` (e.g. via `authAsAdmin` middleware) before the route chain.

## Test Reporting & Coverage
**How do we verify and communicate test results?**

- Run `npm run test` in backend; include `--coverage` for new code (auditLog module). Document any intentional gaps (e.g. not testing every controller in integration if one-per-target is sufficient).

## Manual Testing
**What requires human validation?**

- After implementation: perform create/update/delete on user and lot (and optionally zone, device) in Postman or UI; open GET /SystemLog/getAllSystemLog and confirm new entries appear with correct admin_id, ip, type, target, and safe payloads.
