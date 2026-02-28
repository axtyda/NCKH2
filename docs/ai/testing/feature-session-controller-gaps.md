---
phase: testing
title: Session Controller Gaps – Tests
description: Tests for session controller backend-pattern improvements (sort allowlist, optional transactions with standalone fallback, error handling, logging, RBAC, rate limiting, service layer)
---

## Overview

- **Feature:** Implement \"Gaps and recommendations\" from `knowledge-session-controller.md` for `SessionController`.
- **Code areas:** `SessionController.js`, `SessionService.js`, `errorHandler.js`, `logger.js`, `requestId.js`, `rateLimitSession.js`, `SessionRoutes.js`, `server.js`.
- **Design / implementation docs:**
  - `docs/ai/implementation/knowledge-session-controller.md`
  - `docs/ai/code-review-session-gaps.md`

## Test Coverage Goals

- **Unit tests:** High coverage for new logic:
  - `services/SessionService` (RFID resolution + bill computation paths).
  - `middleware/errorHandler` (status mapping and headersSent guard).
- **Integration tests (future):**
  - Core session flows (entry → exit) through HTTP for at least one happy path and a membership-covered path.
- **Non-goals (for now):**
  - Full end-to-end UI/kiosk flows (covered elsewhere).

## Unit Tests

### Component: `services/SessionService`

**File:** `backend/__tests__/SessionService.test.js`

- [x] `resolveUserFromRfid` – explicit `user_id`:
  - Verifies it returns the user when `user_id` exists.
  - Verifies it throws `ApiError(404)` when the user is missing.
- [x] `resolveUserFromRfid` – guest path via `GuestCard`:
  - When `GuestCard` active and `DEFAULT_GUEST_USER_ID` is configured, returns the guest user.
  - When `DEFAULT_GUEST_USER_ID` is missing, throws `ApiError(400)`.
- [x] `resolveUserFromRfid` – member RFID with inactive membership:
  - Throws `ApiError(400)` with message about non-active member.
- [x] `computeGuestBill` – membership covered:
  - When `membership_covered_at_entry === true`, returns amount `0`, `requirePayment=false`, and does **not** call `User.findOne`.
- [x] `computeGuestBill` – membership active at exit:
  - When membership is not covered at entry but current membership is active, returns amount `0` and `requirePayment=false`.
- [x] `computeGuestBill` – fixed guest amount:
  - When `amount >= 0`, returns that amount, uses existing `bill.currency`, and `requirePayment=true`.
- [x] `computeGuestBill` – guest hourly rate:
  - When `rate_per_hour` is provided and no fixed amount, computes hours from `start_time`..`endTime` (round up) and multiplies.

**Still to consider (optional):**

- [ ] Path where rate is resolved from `RATE_PER_HOUR` env only.
- [ ] Path where rate is resolved from `GuestPayment` rate card (mocking `GuestPayment.findOne`).
- [ ] Error path when no amount and no rate can be resolved (throws `ApiError(400)`).

### Component: `middleware/errorHandler`

**File:** `backend/__tests__/errorHandler.test.js`

- [x] `ApiError` → uses `statusCode` (e.g. 404) and returns `{ message }` body.
- [x] `mongoose.ValidationError` → mapped to HTTP 400.
- [x] Generic `Error` → mapped to HTTP 500.
- [x] `headersSent=true` → handler calls `next(err)` and does **not** send another response.

## Integration Tests (future work)

Planned but not yet implemented; recommended scenarios:

- [ ] **Session entry (guest)**:
  - `POST /api/sessions` (or guest-entry) with RFID, lot_id, **gate_id** (required), verify session created, `membership_covered_at_entry=false`, `events[0].type === 'entry'`. Gate must exist in lot.
- [ ] **Session entry (member, membership-covered)**:
  - `POST /api/sessions` with member card, lot_id, **gate_id**; verify `membership_covered_at_entry=true`.
- [ ] **Exit flow (guest, paid)**:
  - Create ongoing guest session in DB, then `POST /api/sessions/:id/exit` with `rate_per_hour`, verify:
    - `bill.amount` > 0, `bill.status='paid'`, `events` contain `bill_calculated`, `payment_received`, `completed`.
    - `Lot.ongoing_count` decremented.
- [ ] **Exit flow (membership-covered)**:
  - Membership at entry or currently active; `exit` returns `bill.amount=0`, `bill.status='paid'`.
- [ ] **Session entry (gate control)**:
  - Missing `gate_id` → 400.
  - Invalid gate_id (not in lot) → 400.
  - Gate has gate_controller Device but MQTT unavailable → 503 `GATE_CONTROL_UNAVAILABLE`.
- [ ] **Exit override RBAC**:
  - Non-admin token calling `POST /api/sessions/:id/exit-override` → 403.
  - Admin token → 200 and lot count decremented.
- [ ] **Rate limiting**:
  - Burst of requests to `/api/sessions` from a single IP exceeding configured max → 429 with `{ message: 'Too many requests, please try again later.' }`.

## Coverage Strategy

- **Commands:**
  - Unit tests for this feature:
    - `cd backend && npm test -- --runTestsByPath __tests__/SessionService.test.js __tests__/errorHandler.test.js`
  - Full backend tests with coverage (recommended for CI):
    - `cd backend && npm test -- --coverage`
- **Coverage focus:**
  - Ensure all branches of `SessionService.computeGuestBill` and `resolveUserFromRfid` are exercised (membership yes/no, guest, missing env/config).
  - Ensure `errorHandler` covers:
    - `ApiError`,
    - `ValidationError` / `CastError`,
    - generic errors,
    - `headersSent` early-exit.

### Env vars under test

These tests rely on or conceptually cover behavior driven by:

- `DEFAULT_GUEST_USER_ID` – resolving guest users from `GuestCard` in `resolveUserFromRfid`.
- `RATE_PER_HOUR` – default guest hourly rate when request body doesn’t provide `rate_per_hour`.
- `ANPR_CONFIDENCE_THRESHOLD` – used elsewhere in SessionController for review flags (not directly covered here but part of the same feature area).
- `SESSION_RATE_LIMIT_WINDOW_MS`, `SESSION_RATE_LIMIT_MAX` – used by rate-limiter middleware on `/api/sessions` (covered by planned integration tests).

## Manual Testing (lightweight)

Suggested quick manual checks after deployment or local dev:

- [ ] Hit `/api/sessions` endpoints under normal usage and verify logs include `requestId`, method, path, status.
- [ ] Use a valid admin token to call `POST /api/sessions/:id/exit-override` and confirm it works; use a non-admin token and confirm it returns 403.
- [ ] Temporarily lower `SESSION_RATE_LIMIT_MAX` in `.env` and confirm 429 responses under burst load.

## Status

- ✅ **Unit tests** for `SessionService` and `errorHandler` are added and passing.
- ⏳ **Integration tests** for full session flows and RBAC/rate limit behavior are specified but not yet implemented (good follow-up task).

