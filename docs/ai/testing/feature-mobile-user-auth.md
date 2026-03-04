---
phase: testing
title: Testing Strategy
description: Define testing approach, test cases, and quality assurance
---

# Testing Strategy — Mobile User Auth

## Test Coverage Goals
**What level of testing do we aim for?**

- Unit tests for new backend auth controller logic and user password handling (target 100% for new code).
- Integration tests for `POST /api/auth/login` and `POST /api/auth/register`.
- End-to-end tests for mobile login/logout flow and protected API access.

## Unit Tests
**What individual components need testing?**

### AuthController (backend)
- [x] Test case 1: Successful login with valid credentials returns JWT and safe user data. (`backend/__tests__/AuthController.test.js`)
- [x] Test case 2: Login with invalid password returns 401 and does not issue token. (`backend/__tests__/AuthController.test.js`)
- [x] Test case 3: Login with non-existent user returns 401. (`backend/__tests__/AuthController.test.js`)
- [x] Test case 4: Successful registration creates user with hashed password and returns token. (`backend/__tests__/AuthController.test.js`)

### User Model (backend)
- [x] Test case 1: Password is hashed on create/update (`pre('save')`). (`backend/__tests__/UserModel.password.test.js`)
- [x] Test case 2: `comparePassword` correctly validates correct and incorrect passwords. (`backend/__tests__/UserModel.password.test.js`)

## Integration Tests
**How do we test component interactions?**

- [x] Integration scenario 1: `POST /api/auth/register` then `POST /api/auth/login` with same credentials. (`backend/__tests__/AuthController.test.js`)
- [x] Integration scenario 2: Authenticated request to `/api/sessions` using user JWT returns only that user’s sessions. (`backend/__tests__/AuthController.test.js`)
- [x] API endpoint tests: verify `authenticate` middleware accepts user tokens and rejects missing tokens. (`backend/__tests__/AuthController.test.js`)

## End-to-End Tests
**What user flows need validation?**

- [ ] User flow 1: First-time user registers in the mobile app, is automatically logged in, and can open a protected screen.
- [ ] User flow 2: Returning user logs in and sees personalized data (e.g. history).
- [ ] Critical path testing: Logout then blocked access to protected screens until re-login.

## Test Data
**What data do we use for testing?**

- Seed admin user for managing test fixtures if needed.
- Seed or dynamically create test users for auth flows.
- Use isolated test database or collections to avoid polluting production data.

## Test Reporting & Coverage
**How do we verify and communicate test results?**

- Run backend tests with coverage (`npm test -- --coverage` in `backend/`).
- Track coverage for new auth controller and user model code, aiming for 100% line/branch coverage.
- Document any intentional coverage gaps and rationale.

## Manual Testing
**What requires human validation?**

- Verify mobile login/register UX (error messages, loading indicators, validation feedback) via:
  - `app/login.tsx` and `app/register.tsx` screens.
  - Guarded tabs in `app/(tabs)/_layout.tsx` (unauthenticated users redirected to `/login`).
  - Account and modal flows for logout (`app/(tabs)/account.tsx`, `app/modal.tsx`).
- Confirm that protected screens behave correctly on token expiration and logout.
- Check that no sensitive data (passwords, secrets) is visible in network responses or logs.

## Performance Testing
**How do we validate performance?**

- Basic smoke testing for login endpoint under modest concurrent load (e.g. short bursts of login attempts).

## Bug Tracking
**How do we manage issues?**

- Log auth-related issues with clear reproduction steps and affected endpoints.
- Ensure regressions in auth flows trigger updates to this testing plan and coverage.

