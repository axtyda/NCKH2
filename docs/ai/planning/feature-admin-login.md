---
phase: planning
title: Project Planning & Task Breakdown
description: Break down work into actionable tasks and estimate timeline
---

# Project Planning & Task Breakdown

## Progress Reconciliation
**What is the current implementation status?**

- Done
  - Feature documentation set created and validated (`requirements`, `design`, `planning`, `implementation`, `testing` docs).
  - Backend contract/middleware reconnaissance completed and captured in docs.
  - Requirements and design were re-reviewed after scope clarification and now explicitly enforce admin-only desktop frontend authentication.
  - Frontend architecture reconnaissance completed (current routes/settings entry points identified in `frontend`).
  - Implemented frontend admin login screen and route guard (`/login` + protected routes).
  - Implemented backend admin refresh-token session flow (`/api/admins/refresh`) and configurable admin token TTL keys.
  - Added non-production debug logs for login submit/success/failure and route allow/deny.
  - Added settings page lifecycle debug logs (load/save start/success/failure) and validated frontend build.
  - Fixed admin settings principal mismatch: `/api/settings/me` now resolves admin sessions by `admin_id` and persists admin theme preferences.
  - Implemented forced re-login path when refresh-token exchange fails.
  - Added backend admin auth integration tests and validated settings route tests.
  - Known gap formally tracked: backend token TTL is currently `1h` vs target `~30 days`.
- In Progress
  - None at this time.
- Blocked
  - None; implementation can start, but 30-day session persistence requires backend auth/session changes during execution.
- Newly discovered work
  - Align request payload naming with actual backend contract (`user_name` or `email` with `password`) when wiring frontend login form.
  - Decide and implement concrete long-session mechanism (refresh token or equivalent secure renewal path) before declaring milestone completion.

## Milestones
**What are the major checkpoints?**

- [ ] Milestone 1: Admin login flow implemented (UI + API integration + session storage)
- [ ] Milestone 2: Admin route protection and setting page compatibility verified
- [ ] Milestone 3: Debug logging, tests, and regression validation completed

## Task Breakdown
**What specific work needs to be done?**

### Phase 1: Foundation
- [x] Task 1.1: Identify desktop frontend login entry point and existing auth/session architecture
  - [x] Locate frontend login screen or create admin login screen scaffold
  - [x] Identify frontend auth service/client used for current API calls
- [x] Task 1.2: Implement admin login request/response handling
  - [x] Add login form validation and submission handler
  - [x] Persist authenticated admin session state
  - [x] Add debug logs for submit/success/failure (sanitized)
  - [x] Document and implement fix for token-duration mismatch (`1h` current vs `~30 days` target)

### Phase 2: Core Features
- [x] Task 2.1: Add admin authorization guard for protected features
  - [x] Implement role check helper (`role === admin`)
  - [x] Enforce guard before entering protected routes/components
  - [x] Add debug logs for allow/deny decisions
- [x] Task 2.2: Ensure `setting` page works post-login
  - [x] Verify page navigation and data loading under admin session
  - [x] Fix any auth-context dependencies/regressions
  - [x] Add debug logs around setting-page auth lifecycle

### Phase 3: Integration & Polish
- [x] Task 3.1: Improve error handling and session edge cases
  - [x] Handle invalid credentials, network errors, and expired session
  - [x] Add safe user-facing messages and console diagnostics
  - [x] Finalize long-session mechanism (refresh/session renewal) and verify persistence target
- [x] Task 3.2: Add tests and regression checks
  - [x] Unit tests for login handler and role guard
  - [x] Integration tests for login -> setting page access flow
  - [ ] Manual regression checklist for existing management app behavior

## Dependencies
**What needs to happen in what order?**

- Task dependencies and blockers
  - Session model must be stable before implementing route guard.
  - Route guard must be in place before setting-page compatibility validation.
- External dependencies (APIs, services, etc.)
  - Auth API endpoint with admin-role response contract.
  - Backend auth/session contract update to support approximately 30-day admin persistence.
- Team/resource dependencies
  - Backend confirmation for role claim format.
  - QA support for regression pass on setting page behavior.

## Timeline & Estimates
**When will things be done?**

- Estimated effort per task/phase
  - Phase 1: 0.5-1 day
  - Phase 2: 0.5-1 day
  - Phase 3: 0.5 day
- Target dates for milestones
  - M1: Day 1
  - M2: Day 2
  - M3: Day 2-3
- Buffer for unknowns
  - Add 0.5 day for auth-contract mismatch or routing regressions.

## Risks & Mitigation
**What could go wrong?**

- Technical risks
  - Existing auth flow assumptions may conflict with admin-only route checks.
  - Current backend `1h` token expiry may break expected 30-day persisted login behavior.
  - Mitigation: implement auth adapter layer and keep changes localized.
- Resource risks
  - Limited backend availability for auth contract updates.
  - Mitigation: mock contract for frontend integration and validate later.
- Dependency risks
  - Setting page may have hidden dependencies on current unauthenticated behavior.
  - Mitigation: run targeted regression tests on all setting actions.

## Resources Needed
**What do we need to succeed?**

- Team members and roles
  - Frontend engineer, backend engineer, QA tester.
- Tools and services
  - Existing API environment, console logging, test runner.
- Infrastructure
  - Dev backend and management app staging environment.
- Documentation/knowledge
  - This requirements/design/planning set plus existing auth docs.

## Next Actions (Execution-Ready)
**What should be done next?**

- 1) Start Phase 3 Task 3.1:
- 1) Run manual frontend verification:
  - Validate login, refresh persistence, logout, and settings save flows against backend.
- 2) Confirm milestone closure:
  - Mark Milestone 1-3 complete once manual regression checks pass.
- 3) Continue workflow:
  - Run `/check-implementation` after manual verification.

## Session Summary
**What changed in this planning update?**

- Completed
  - Scope pivot finalized: feature is now strictly desktop frontend admin authentication (mobile-app auth unaffected).
  - Requirements and design updated/revalidated to match admin-only policy.
  - Task 1.1 marked done based on frontend/backend auth architecture mapping.
- In Progress
  - None.
- Blocked
  - None.
- New tasks
  - No additional tasks added beyond existing plan; execution can proceed with Task 1.2.

