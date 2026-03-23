---
phase: planning
title: Project Planning & Task Breakdown
description: Break down work into actionable tasks and estimate timeline
---

# Project Planning & Task Breakdown

## Milestones
**What are the major checkpoints?**

- [x] Milestone 1: Requirements/design validated for Sepay mobile deep-link return flow.
- [ ] Milestone 2: Post-payment verification and status handling support Expo-proxy return and canonical statuses (without initiation-flow changes).
- [ ] Milestone 3: Mobile deep-link handling + popup UX complete, tested, and documented.

## Task Breakdown
**What specific work needs to be done?**

### Phase 1: Foundation
- [ ] Task 1.1: Confirm and finalize deep-link URL strategy for dev/staging/prod (Expo proxy vs native scheme/universal link).
- [x] Task 1.2: Define canonical payment status contract (`success|pending|failed|cancelled`) between backend and mobile app.
- [x] Task 1.3: Add/update feature docs with endpoint params, redirect payload, and acceptance criteria.

### Phase 2: Core Features
- [x] Task 2.1: Confirm existing backend Sepay payment creation flow remains unchanged and keep current return URL generation as-is.
- [x] Task 2.2: Implement/adjust backend payment verification endpoint with idempotent membership activation response.
- [x] Task 2.3: Implement mobile deep-link route handling and trigger verify-status API call.
- [x] Task 2.4: Implement popup notification states (processing/success/pending/failure) and post-popup navigation behavior.

### Phase 3: Integration & Polish
- [x] Task 3.1: Add telemetry/logging for payment return events, verification outcomes, and duplicate deep-link handling.
- [ ] Task 3.2: Add automated tests (backend unit/integration + mobile route/state tests) and manual QA checklist.
- [ ] Task 3.3: Update implementation/testing docs and finalize rollout checklist.

## Dependencies
**What needs to happen in what order?**

- Task dependencies and blockers
  - 1.1 must complete before 2.3.
  - 1.2 must complete before 2.2 and 2.4.
  - 2.1 is a scope confirmation gate before implementation begins.
  - 2.2 should be in place before validating 2.3/2.4 end-to-end.
  - 3.2 depends on 2.2, 2.3, and 2.4 landing first.
- External dependencies (APIs, services, etc.)
  - Sepay supports configured return URL and webhook/status verification access.
  - Expo deep-link/proxy behavior is stable for target environments.
- Team/resource dependencies
  - Backend and mobile developers align on verification response contract and message keys.

## Timeline & Estimates
**When will things be done?**

- Estimated effort per task/phase
  - Phase 1: 0.5-1 day
  - Phase 2: 2-3 days
  - Phase 3: 1-1.5 days
- Target dates for milestones
  - M1: Day 1
  - M2: Day 3-4
  - M3: Day 5-6
- Buffer for unknowns
  - Add 20-30% buffer for provider redirect/webhook inconsistencies across environments.

## Risks & Mitigation
**What could go wrong?**

- Technical risks
  - Redirect payload from Sepay may be incomplete/inconsistent.
  - Webhook delay may conflict with immediate success UX expectations.
- Resource risks
  - Cross-team contract mismatch between mobile and backend slows integration.
- Dependency risks
  - Expo proxy behavior differences across SDK versions/environments.
- Mitigation strategies
  - Treat backend verification as source of truth and support pending-state retries.
  - Add robust logs around transactionRef lifecycle.
  - Validate deep-link contract in shared test fixtures before implementation.

## Progress Reconciliation (Current)
**Status update based on work completed so far**

### Done
- [x] Milestone 1: Requirements and design docs reviewed and aligned.
- [x] Task 1.2: Canonical status contract finalized in docs.
- [x] Task 1.3: Requirements/design/planning/implementation/testing docs created and updated.
- [x] Task 2.1: Scope decision recorded: keep existing "Confirm & pay" initiation flow unchanged.
- [x] Task 2.2: Backend verification endpoint added (`POST /api/memberships/payments/:paymentId/verify-sepay`) with idempotent activation response.
- [x] Task 2.3: Mobile deep-link return handling implemented via auth-session return and dedicated return screen route.
- [x] Task 2.4: Processing-first UX + success popup + membership overview navigation implemented.
- [x] Task 3.1: Telemetry/logging added (`payment_redirect_received`, `membership_verify_success`, backend verify logs with request_id/payment_id/status).

### In Progress
- [ ] Task 1.1: Deep-link strategy finalization is partial (development uses Expo proxy; production pattern still open).
 - [ ] Task 3.2: Automated test expansion in progress (mobile API + backend verify tests validated; return-screen UI and negative auth/ownership tests pending).
- [ ] Task 3.3: Implementation/testing docs updated with concrete artifacts; rollout checklist sign-off still pending.

### Blocked
- [ ] Production deep-link pattern decision (`universal link` vs app scheme) is pending.
- [ ] Exact Sepay redirect query param contract (transaction id/status/signature field names) needs confirmation from implemented adapter/API behavior.
- [ ] Manual customer-report operational workflow (required fields, destination channel, SLA owner) needs support-team confirmation.

### Newly Discovered Work
- [ ] Add/confirm API contract for pending-state manual report submission from mobile.
- [ ] Add analytics events for return funnel measurement (`payment_redirect_received`, `membership_verify_success`) and define dashboard owner.

## Next 2-3 Actionable Tasks
- [ ] Finish Task 3.2: add mobile return-screen UI tests and backend auth/ownership negative-case tests.
- [ ] Finish Task 3.3: finalize rollout checklist and QA sign-off notes in docs.
- [ ] Resolve remaining 1.1/blocked items in parallel by finalizing production deep-link mode and Sepay redirect param contract.

## Planning Summary Paragraph
This feature has completed documentation, scope alignment, and the core post-payment implementation path while keeping initiation unchanged. Backend verification and mobile deep-link return UX are now in place. Remaining execution centers on telemetry and tests, while finalizing production deep-link mode and Sepay redirect parameter contract to reduce deployment risk.

## Resources Needed
**What do we need to succeed?**

- Team members and roles
  - 1 backend engineer, 1 mobile engineer, 1 QA/support validator.
- Tools and services
  - Sepay sandbox/production credentials, Expo development tooling, API monitoring logs.
- Infrastructure
  - Backend environment with reachable webhook endpoint.
- Documentation/knowledge
  - Existing payment flow docs and membership business rules.

