---
phase: testing
title: Testing Strategy
description: Define testing approach, test cases, and quality assurance
---

# Testing Strategy — Session Completion Mode

## Test Coverage Goals
**What level of testing do we aim for?**

- Unit test coverage target: 100% of new/changed code related to config loading and any config endpoints.
- Integration test scope: critical session flows in both `operator` and `kiosk` modes.
- End-to-end test scenarios: key operator and kiosk user journeys for guest and member flows.

## Unit Tests
**What individual components need testing?**

### Config/module for session completion mode
- [ ] Test case 1: Reads valid env values (`operator`, `kiosk`) and exposes them correctly.
- [ ] Test case 2: Handles invalid/missing env value by defaulting safely and/or throwing a clear error.
- [ ] Additional coverage: Ensures no per-request env parsing; uses a single config source.

### (Optional) Config endpoint
- [ ] Test case 1: Returns the configured session completion mode as JSON.
- [ ] Test case 2: Returns appropriate error if configuration is not available or misconfigured.
- [ ] Additional coverage: Access control if the endpoint is restricted.

## Integration Tests
**How do we test component interactions?**

- [ ] Integration scenario 1: Operator mode — guest flow
  - Create guest session, calculate bill, process payment, complete via `completeSession` or `exitFlow`, verify session status and lot count.
- [ ] Integration scenario 2: Operator mode — member flow
  - Membership-covered session; complete via operator-triggered exit and verify no payment required.
- [ ] Integration scenario 3: Kiosk mode — guest flow
  - Use lookup-by-rfid + `exitFlow` (atomic) from kiosk; verify bill calculation, payment handling, and session completion.
- [ ] Integration scenario 4: Kiosk mode — member flow
  - Membership-covered session; kiosk uses `exitFlow`, verify amount 0 and successful completion.

## End-to-End Tests
**What user flows need validation?**

- [ ] User flow 1: Operator-led site
  - Driver interacts with operator at entry and exit; operator UI uses endpoints consistent with `operator` mode.
- [ ] User flow 2: Kiosk-led site
  - Driver self-services via kiosks at entry/exit; exit kiosk uses `exitFlow` as atomic path.
- [ ] Critical path testing
  - Confirm that changing the env var between deployments leads to expected behavior in UI and flows.
- [ ] Regression of adjacent features
  - Ensure existing session flows still work when the env var is introduced but left at default.

## Test Data
**What data do we use for testing?**

- Test fixtures and mocks
  - Sample users (members/guests), lots, guest cards, and sessions.
- Seed data requirements
  - Seed admin user and basic lot configuration as per existing backend testing setup.
- Test database setup
  - Use a separate test database or in-memory MongoDB as per project standards.

## Test Reporting & Coverage
**How do we verify and communicate test results?**

- Use existing test commands (e.g. `npm test` with coverage) to verify new tests.
- Track coverage for the config module and any new endpoints; aim for ≥ 90–100%.

## Manual Testing
**What requires human validation?**

- UI/UX testing checklist
  - Verify operator UI clearly reflects operator-led completion (buttons/actions).
  - Verify kiosk UI behaves as expected in kiosk mode (atomic exit).
- Browser/device compatibility
  - Basic cross-browser checks for any web-based operator/kiosk UIs.
- Smoke tests after deployment
  - Confirm that changing the env var and redeploying produces the intended behavior in staging before production.

## Performance Testing
**How do we validate performance?**

- Load testing scenarios
  - Basic session flow under load in both modes to ensure config lookup is not a bottleneck.

## Bug Tracking
**How do we manage issues?**

- Use existing issue tracking process and labels to log any regressions related to session completion mode.

