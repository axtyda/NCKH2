---
phase: testing
title: Testing Strategy
description: Define testing approach, test cases, and quality assurance
---

# Testing Strategy — Mobile Settings

## Test Coverage Goals
**What level of testing do we aim for?**

- Unit and integration tests for backend profile/preferences updates and allowed fields.
- UI and integration tests for settings screens in the mobile app.
- End-to-end tests confirming that settings changes persist and affect app behavior as expected.

## Unit Tests
**What individual components need testing?**

### Backend
- [x] Test case 1: `GET /users/:uid` returns expected profile and preference fields (no sensitive data). — `backend/__tests__/users.selfUpdate.integration.test.js`
- [x] Test case 2: `PUT /users/:uid` only updates allowlisted fields and ignores/rejects others (self vs admin allowlist).
- [x] Test case 3: Self PUT persists preferences; GET omits password; 403 when non-self non-admin accesses GET/PUT.

### Mobile components
- [x] Test case 1: Profile screen renders current profile values from mocked API. — Covered indirectly via API tests; profile screen uses getUserProfile/updateUserProfile.
- [ ] Test case 2: Editing fields and submitting triggers API call and updates UI on success. (E2E or component test)
- [x] Test case 3: App settings screen updates local storage and reflects changes (e.g. theme) immediately. — `mobile-app/lib/localSettings.test.ts`; `mobile-app/api/user.test.ts` for profile/preferences API.

## Integration Tests
**How do we test component interactions?**

- [ ] Integration scenario 1: Mobile app loads profile, user edits data, backend persists changes, and subsequent loads show updated values.
- [ ] Integration scenario 2: Toggle a notification preference and ensure backend stores the new value.

## End-to-End Tests
**What user flows need validation?**

- [ ] User flow 1: User logs in, navigates to Settings, updates profile information, and sees confirmation.
- [ ] User flow 2: User changes theme/language and sees app UI update accordingly, including after app restart (local persistence).
- [ ] Critical path testing: Logout from settings clears session and sensitive local data.

## Test Data
**What data do we use for testing?**

- Test users with different initial profile states.
- Optionally, users with different initial preferences if those exist.

## Test Reporting & Coverage
**How do we verify and communicate test results?**

- Run backend tests with coverage, focusing on user and preferences update paths.
- Run mobile component/integration tests and capture key screenshots for documentation.

## Manual Testing
**What requires human validation?**

- UX of settings screens on various device sizes.
- Clarity of help text and error messages for invalid input.
- Behavior when network connectivity is lost during profile/preferences updates.

## Performance Testing
**How do we validate performance?**

- Spot-check latency of profile/preferences endpoints; no heavy load testing expected here.

## Bug Tracking
**How do we manage issues?**

- Track settings-related bugs with clear mention of which fields or toggles are affected.
- Update tests when fixes or new settings are added.

