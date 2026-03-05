---
phase: testing
title: Testing Strategy
description: Define testing approach, test cases, and quality assurance
---

# Testing Strategy — Mobile History & Receipts

## Test Coverage Goals
**What level of testing do we aim for?**

- Strong unit and integration test coverage for backend session APIs as used by mobile history/receipts.
- UI and integration tests for mobile history list and detail screens.
- End-to-end tests confirming that a logged-in user can view their history and receipt details.

## Unit Tests
**What individual components need testing?**

### Backend (Session module)
- [ ] Test case 1: `GET /api/sessions` returns only sessions for the authenticated non-admin user.  
  - **Setup**: Seed multiple sessions in the DB for user A and user B.  
  - **Steps**: Call `GET /api/sessions` with JWT for user A.  
  - **Assert**: Response `data` contains only sessions where `session.userId === userA.id`.
- [ ] Test case 2: Pagination parameters (page/limit) work as expected.  
  - **Setup**: Seed > 30 sessions for a single user.  
  - **Steps**: Call `GET /api/sessions?page=1&limit=10` and `page=2&limit=10`.  
  - **Assert**: No overlap between pages; `pagination.current_page`, `total_pages`, `total_items`, `items_per_page` are consistent.
- [ ] Test case 3: `GET /api/sessions/:session_id` returns session when owned by user and 403/404 otherwise.  
  - **Setup**: Create a session S for user A.  
  - **Steps**:  
    - Call detail endpoint with JWT for user A.  
    - Call again with JWT for user B.  
  - **Assert**: First call returns 200 + DTO; second call returns 403 or 404 per policy.
- [ ] Test case 4: DTO mapping returns correct, safe field subsets.  
  - **Setup**: Create a `Session` document with internal fields populated (events, raw bill metadata).  
  - **Steps**: Invoke mapper directly in a unit test.  
  - **Assert**: Output matches `MobileSessionSummary` / `MobileSessionDetail` shapes and does **not** include internal fields.

### Mobile components
- [ ] Test case 1: History list component renders a list of sessions from mocked API data.  
  - **Setup**: Mock `getUserSessions` to resolve with 2–3 summary items.  
  - **Steps**: Render `HistoryListScreen`.  
  - **Assert**: See header text and one row per session with lot name and formatted date/time.
- [ ] Test case 2: Tapping a list item loads and shows receipt detail.  
  - **Setup**: Mock `getUserSessions` (summary) and `getSessionById` (detail) for a single session.  
  - **Steps**: Render screen, press first row.  
  - **Assert**: Detail area shows rate label, total, list price, discount, method, and issued-at timestamp.
- [ ] Test case 3: Error and membership-gated states.  
  - **Setup**:  
    - Scenario A: `getUserSessions` rejects with `{ status: 403, body: { code: 'MEMBERSHIP_REQUIRED_FOR_HISTORY' } }`.  
    - Scenario B: `getUserSessions` rejects with a generic error.  
  - **Steps**: Render screen in each scenario.  
  - **Assert**:  
    - A: Membership gating message is shown, no list items rendered.  
    - B: Generic error message is shown and no retry loop occurs.

## Integration Tests
**How do we test component interactions?**

- [ ] Integration scenario 1: Auth + history list.  
  - **Setup**: Start backend with seeded users/sessions; have a test user with valid JWT.  
  - **Steps**: From a test client, simulate login to obtain JWT, then call `/api/sessions` with that token.  
  - **Assert**: Only that user’s sessions are returned; 401 on missing/invalid token.
- [ ] Integration scenario 2: History → Detail flow.  
  - **Setup**: Same as above with at least one completed session including a receipt.  
  - **Steps**: Call `/api/sessions` to get a session ID, then call `/api/sessions/:session_id`.  
  - **Assert**: Detail response matches the DTO contract (all required fields present, amounts consistent with summary).
- [ ] Integration scenario 3: Auth, membership gating, and token expiry.  
  - **Setup**: Configure membership guard to distinguish: no membership, active membership, expired/invalid refresh token.  
  - **Steps**:  
    - Call APIs with user lacking membership.  
    - Call with expired/invalid refresh token.  
  - **Assert**:  
    - No-membership user receives 403 + `MEMBERSHIP_REQUIRED_FOR_HISTORY`.  
    - Expired/invalid token produces the configured “refresh token expired” behavior and surfaces a clear error for the mobile client.

## End-to-End Tests
**What user flows need validation?**

- [ ] User flow 1: Logged-in member views history.  
  - **Setup**: Test user with active membership + RFID and multiple completed sessions.  
  - **Steps**: On a device/emulator, log in, navigate to History tab.  
  - **Assert**: Non-empty list loads within acceptable time; items show lot, date/time, and membership-covered/amount labels.
- [ ] User flow 2: Member views receipt details and returns.  
  - **Setup**: Same user; pick a session with a non-zero list price but fully covered by membership.  
  - **Steps**: Tap the session, inspect receipt, navigate back.  
  - **Assert**: Detail matches backend data (duration, rate, list price, discount, total, method, transaction ID), and back navigation returns to the same list position.
- [ ] User flow 3: Empty history and unpaid/ongoing sessions.  
  - **Setup**:  
    - User with no historical sessions.  
    - User with at least one ongoing/unpaid session.  
  - **Steps**: Log in as each user and open History tab.  
  - **Assert**:  
    - Empty-history user sees “No completed sessions yet.” with no errors.  
    - Ongoing/unpaid sessions are clearly labeled (e.g. “ongoing” / unpaid) and do not break receipt view.

## Test Data
**What data do we use for testing?**

- Seed or create multiple sessions for a test user, covering:
  - Completed + paid sessions (with receipts).
  - Completed but unpaid (if allowed).
  - Ongoing sessions.
- Include variety in lots, times, and amounts to validate formatting.

## Test Reporting & Coverage
**How do we verify and communicate test results?**

- **Backend**: Run backend test suite with coverage (e.g. `npm test -- --coverage` in the backend project) and confirm session controllers, DTO mappers, and membership guard are covered by the above unit/integration tests.
- **Mobile**: Run mobile Jest tests (e.g. `cd mobile-app && npm test` once UI tests are added) and track coverage for `parking.ts` and `HistoryListScreen`.
- Capture screenshots or recordings of mobile E2E flows (history list, receipt detail, empty/gated states) and attach them to this doc or linked tickets.

## Manual Testing
**What requires human validation?**

- Visual correctness and readability of history and receipt screens.
- Usability of pagination or “load more” behavior for long histories.
- Clarity of labels and error/empty states.

## Performance Testing
**How do we validate performance?**

- Basic load tests for `GET /api/sessions` under typical concurrent access.
- Manual checks of performance on mobile devices with longer session histories.

## Bug Tracking
**How do we manage issues?**

- Track history/receipt-related bugs with clear repro steps and reference to sample sessions.
- Ensure regression tests or additional coverage are added when bugs are fixed.

