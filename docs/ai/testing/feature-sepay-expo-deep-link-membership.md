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

### Component/Module 1
- [x] Test case 1: Membership verification endpoint returns canonical status payload for successful payment and activates membership idempotently (`backend/__tests__/MembershipController.verifySepay.test.js`).
- [x] Test case 2: Membership verification endpoint returns pending/inactive state without unintended activation (`backend/__tests__/MembershipController.verifySepay.test.js`).
- [ ] Additional coverage: Unknown status fallback and invalid/missing redirect params.

### Component/Module 2
- [x] Test case 1: API client verify helper calls correct endpoint and handles success/failure (`mobile-app/api/memberships.test.ts`).
- [x] Test case 2: Purchase initiation includes optional return URL and save-payment flags (`mobile-app/api/memberships.test.ts`).
- [ ] Additional coverage: Deep-link screen UI states and duplicate deep-link event handling (pending).

## Integration Tests
**How do we test component interactions?**

- [ ] Integration scenario 1: Create payment -> redirect deep link -> verify -> membership active.
- [ ] Integration scenario 2: Redirect with pending -> later verification success -> UI updates correctly.
- [ ] API endpoint tests: Verify endpoint enforces auth and transaction ownership.
- [ ] Integration scenario 3 (failure mode / rollback): Redirect success-like payload but backend verification fails; no activation and failure messaging shown.

## End-to-End Tests
**What user flows need validation?**

- [ ] User flow 1: Mobile membership purchase via Sepay returns to app and shows success popup.
- [ ] User flow 2: Payment cancelled/failed returns with actionable retry UX.
- [ ] Critical path testing: Membership status persists after app restart/reopen.
- [ ] Regression of adjacent features: Existing membership display and renewal paths remain functional.

## Test Data
**What data do we use for testing?**

- Test fixtures and mocks
  - Mock Sepay redirect payloads (success/pending/failed/cancelled).
  - Mock webhook timing race conditions.
- Seed data requirements
  - Test users with no membership and with active membership for renewal scenarios.
- Test database setup
  - Seed transaction rows keyed by known `transactionRef` values.

## Test Reporting & Coverage
**How do we verify and communicate test results?**

- Coverage commands and thresholds (`npm run test -- --coverage`)
- Coverage gaps (files/functions below 100% and rationale)
- Links to test reports or dashboards
- Manual testing outcomes and sign-off

### Executed Automated Tests
- Backend: `npm test -- MembershipController.verifySepay.test.js --runInBand` -> pass (2 tests).
- Mobile: `npm test -- memberships.test.ts --runInBand` -> pass (15 tests).

### Current Coverage Gaps
- Mobile UI route `app/membership/payment-return.tsx` has no dedicated UI state/unit tests yet.
- End-to-end deep-link return behavior requires device-level testing in Expo environments.

## Manual Testing
**What requires human validation?**

- UI/UX testing checklist (include accessibility)
  - [ ] Validate processing state appears immediately after return from Sepay.
  - [ ] Validate success popup content and dismiss behavior navigate to membership overview.
  - [ ] Validate failed/cancelled states show actionable path.
- Browser/device compatibility
  - [ ] Validate deep-link return on Android/iOS in Expo dev and production-like builds.
- Smoke tests after deployment
  - [ ] End-to-end purchase in staging with real provider callbacks/webhooks.

## Performance Testing
**How do we validate performance?**

- Load testing scenarios
  - Burst verification requests for same and different transaction references.
- Stress testing approach
  - Simulate delayed webhooks and repeated deep-link callbacks.
- Performance benchmarks
  - Measure time from app return to final UI confirmation.

## Bug Tracking
**How do we manage issues?**

- Issue tracking process
  - Tag issues with `payments`, `mobile`, and `deep-link`.
- Bug severity levels
  - High: false-positive activation or failed activation after successful payment.
- Regression testing strategy
  - Re-run core purchase flow suite on each payment-related change.

