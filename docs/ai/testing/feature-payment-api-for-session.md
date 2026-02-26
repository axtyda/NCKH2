---
phase: testing
title: Testing Strategy — Payment API for Session
description: Testing approach for real payment handling in session flow
---

# Testing Strategy — Payment API for Session

## Test Coverage Goals
**What level of testing do we aim for?**

- Unit test coverage target: 100% of new/changed code (PaymentService, CashDrawerService, SessionController payment paths, SePay adapter and webhook handler).
- Integration: processPayment flow for cash (success/reject), membership-covered sessions, and idempotency for the session API; SePay initiate/webhook flows are exercised end-to-end against the sandbox environment.
- Alignment with requirements: guest session can be paid via cash drawer confirm (and via membership where applicable); kiosk-compatible (same payment API surface whether or not a gateway is configured).

## Unit Tests
**What individual components need testing?**

### PaymentService
- [x] Card/QR: `initiate` validates methods and, when SePay is not configured, throws a clear “SePay gateway is not configured” error; when configured, calls SePay adapter and returns `{ payment_url, session_id, provider: 'sepay' }` without mutating session state.
- [x] Cash with `payment_data.cash_drawer_confirmed`: CashDrawerService validates, returns success so controller can mark paid.
- [x] Cash without cash_drawer_confirmed: throws/returns 400; session not marked paid.
- [x] Invalid method: throws or returns 400.
- [x] Adapter failure on initiate (future gateway): error propagated; no session update.

### CashDrawerService
- [x] validateAndConfirm(payment_data): cash_drawer_confirmed true → success; missing or false → throw/400.

### Webhook handler (SePay gateway)
- [x] Valid callback (signature ok, amount match, session exists): session bill marked paid, receipt stored; response 200.
- [x] Invalid signature: response 400; session unchanged.
- [x] Amount mismatch: 400; session unchanged.
- [x] Duplicate transaction id (same gateway transaction id): 200 idempotent; session not updated twice.

## Integration Tests
**How do we test component interactions?**

- **Postman:** Use **Session Payment – Integration** collection (`backend/postman/session-payment-integration.postman_collection.json`). See `backend/postman/README.md` for variables and run order. With SePay sandbox configured, gateway-related requests should return a real `payment_url` and, after completing payment on SePay, the webhook should mark the bill as paid.
- [x] POST `/api/sessions/:id/payment` with `method=cash` and `payment_data.cash_drawer_confirmed`: session bill marked paid, receipt stored (Postman: request 2).
- [x] Cash without `cash_drawer_confirmed`: 400 (Postman: request 3).
- [x] POST exit with `payment_method=cash` and `cash_drawer_confirmed`: atomic flow (use Entry→Exit Flows collection).

## End-to-End Tests
**What user flows need validation?**

- [ ] Guest entry → calculate bill → pay cash (with cash_drawer_confirmed) → complete: session complete, receipt present.
- [ ] Guest entry → calculate bill → initiate card/QR (get payment_url) → complete payment on SePay sandbox → webhook callback marks session paid → atomic exit flow completes session: receipt has SePay gateway fields.
- [ ] Kiosk token: initiate payment returns payment_url; webhook (no auth) updates session; atomic exit flow with kiosk token works (RBAC).

## Test Data
**What data do we use for testing?**

- Existing session seed/fixtures; create unpaid session for payment tests (cash and membership).

## Test Reporting & Coverage
**How do we verify and communicate test results?**

- `npm run test -- --coverage` in backend; maintain or improve coverage for new services.
- Document any excluded lines (e.g. gateway client internals) and rationale.

## Manual Testing
**What requires human validation?**

- SePay sandbox: initiate payment (get URL), complete payment in browser, ensure webhook is called (e.g. ngrok) and session is marked paid; verify receipt and SePay merchant dashboard/portal. Follow SePay’s recommended signing/HMAC configuration in the merchant portal so it matches the adapter configuration.
- Cash drawer: confirm flow with cash_drawer_confirmed; reject without it.
- Kiosk: run initiate → redirect → webhook flow; verify idempotency (duplicate webhook returns 200, no double update).

## Performance Testing
**How do we validate performance?**

- Initiate endpoint: assert response (payment_url) within ~1s.
- Webhook endpoint: respond 200 within a few seconds so SePay does not retry; no long synchronous work in webhook.

## Integration Test Report (Postman)

Results from **Session Payment – Integration** collection:

| # | Request | Result | Notes |
|---|---------|--------|-------|
| 1 | Initiate payment (gateway) | Pass | Returns `payment_url`; opening it reaches SePay sandbox. Session remains unpaid until webhook. |
| 2 | Cash payment (success – with cash_drawer_confirmed) | Pass | Session bill marked paid, receipt `provider: cash`, `confirmed_via: cash_drawer`. |
| 3 | Cash payment (reject – no cash_drawer_confirmed) | Pass | 400, message about confirmation. |
| 4 | Get session (verify bill/receipt) | Pass | Confirms `bill.status` and receipt after payment (cash or SePay). |

## Bug Tracking
**How do we manage issues?**

- Follow project issue process; regressions in session payment/exit covered by integration tests above.
