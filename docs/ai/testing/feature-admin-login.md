---
phase: testing
title: Testing Strategy
description: Define testing approach, test cases, and quality assurance
---

# Testing Strategy

## Test Coverage Goals
**What level of testing do we aim for?**

- Unit test coverage target (default: 100% of new/changed code)
- Integration test scope (critical paths + error handling)
- End-to-end test scenarios (key user journeys)
- Alignment with requirements/design acceptance criteria

## Unit Tests
**What individual components need testing?**

### Auth/Login Module
- [x] Test case 1: Valid admin credentials produce authenticated admin session.
- [x] Test case 2: Invalid credentials return expected error state and message.
- [x] Additional coverage: Network error/401 branch and refresh retry handling.

### Authorization Guard Module
- [x] Test case 1: `role=admin` and valid session allows route access.
- [x] Test case 2: Missing/invalid role denies route access.
- [x] Additional coverage: Session bootstrap + route guard redirect behavior covered in `App` tests.

## Integration Tests
**How do we test component interactions?**

- [x] Integration scenario 1: Login screen -> auth API -> session state update.
- [x] Integration scenario 2: Session state -> route guard -> setting page entry.
- [x] API endpoint tests: Admin login response contract includes role and token.
- [x] Integration scenario 3 (failure mode / rollback): Auth failure keeps user on login and blocks protected route.

## End-to-End Tests
**What user flows need validation?**

- [ ] User flow 1: Admin logs in and accesses setting page successfully.
- [ ] User flow 2: Non-admin cannot access protected management page.
- [ ] Critical path testing: Session expires then user is redirected to login.
- [ ] Regression of adjacent features: Existing setting actions remain functional after login.

## Test Data
**What data do we use for testing?**

- Test fixtures and mocks
  - Mock admin user, non-admin user, invalid credential responses.
- Seed data requirements
  - Backend seeded with admin account and role mapping.
- Test database setup
  - Isolated auth test environment where possible.

## Test Reporting & Coverage
**How do we verify and communicate test results?**

- Coverage commands and thresholds (`npm run test -- --coverage`)
- Coverage gaps (files/functions below 100% and rationale)
- Links to test reports or dashboards
- Manual testing outcomes and sign-off

### Latest Executed Checks
- [x] `frontend`: `npm run build` passes after admin auth/guard/session updates.
- [x] `backend`: `npm test -- --runInBand --testPathPattern=AdminAuthController.test.js` passes (4/4).
- [x] `backend`: `npm test -- --runInBand --testPathPattern=settingsRoutes.integration.test.js` passes (4/4) after admin settings principal fix.
- [x] `frontend`: `npm test -- src/services/adminAuthService.test.js src/pages/AdminLoginPage.test.jsx src/App.test.jsx` passes (9/9).
- [x] `frontend`: `npm run test:coverage -- src/services/adminAuthService.test.js src/pages/AdminLoginPage.test.jsx src/App.test.jsx` passes (9/9). Note: coverage output still reports only `src/components/ui/Radio.jsx` because `frontend/vite.config.js` currently scopes coverage include to that file.

### Added Test Files (Phase 7)
- `frontend/src/services/adminAuthService.test.js`
  - Validates token persistence, refresh-on-401 retry, unauthorized-handler invocation on refresh failure, and legacy access token fallback.
- `frontend/src/pages/AdminLoginPage.test.jsx`
  - Validates required field handling and payload mapping (`email` vs `user_name`) to `onLogin`.
- `frontend/src/App.test.jsx`
  - Validates admin route-guard flow: unauthenticated users land on login, authenticated admin users redirect to settings.

## Manual Testing
**What requires human validation?**

- UI/UX testing checklist (include accessibility)
  - Login form validation, error states, and post-login navigation clarity.
- Browser/device compatibility
  - Validate on target management app platforms/devices.
- Smoke tests after deployment
  - Confirm admin login + setting page access in staging.

## Performance Testing
**How do we validate performance?**

- Load testing scenarios
  - Burst login attempts within expected admin usage range.
- Stress testing approach
  - Simulate auth endpoint failure and retry behavior.
- Performance benchmarks
  - Guard checks should not cause visible UI lag.

## Bug Tracking
**How do we manage issues?**

- Issue tracking process
  - Record defects with reproducible steps and log excerpts.
- Bug severity levels
  - Blocker: unauthorized access allowed; High: setting page broken post-login.
- Regression testing strategy
  - Re-run login/guard/setting scenarios after each auth-related change.

