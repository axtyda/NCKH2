---
phase: testing
title: Testing Strategy — Mobile Membership Sepay Gateway & Wallet
description: Define testing approach, test cases, and quality assurance for Sepay-backed membership purchase, wallet, and auto-renew.
---

# Testing Strategy — Mobile Membership Sepay Gateway & Wallet

## Test Coverage Goals
**What level of testing do we aim for?**

- 100% unit test coverage on new backend modules:
  - `Payment`, `Wallet`, `WalletPaymentMethod` model behaviors that include custom pre-save hooks.
  - `SepayMembershipService`, `WalletService`, and `AutoRenewService`.
  - Extended `paymentRoutes` webhook and checkout logic for membership payments.
- Integration tests for critical flows:
  - Membership purchase via SePay (`purchase-sepay` + webhook → membership `status: "yes"`).
  - Wallet APIs + auto-renew configuration.
  - Auto-renew job creating renewal payments and the webhook extending membership.
- Mobile-side tests:
  - API client behavior for `initiateSepayMembershipPurchase`.
  - Basic smoke tests around the membership `purchase` screen behavior when payment initiation succeeds/fails.

## Unit Tests
**What individual components need testing?**

### Backend — `SepayMembershipService`
- [ ] Test case: creates a `Payment` document for a valid user + membership and returns a SePay checkout URL (happy path).
- [ ] Test case: throws when SePay is not configured.
- [ ] Test case: throws when membership does not exist.
- [ ] Test case: throws when `walletPaymentMethodId` is provided but method is missing or invalid.
- [ ] Additional coverage: verify amount normalization (Decimal128 → number) and that `type` is set to `"one_time"` or `"renewal"` as requested.

### Backend — `WalletService` and `WalletController`
- [ ] Test case: `getOrCreateWalletForUser` returns an existing wallet or creates a new one with `user_id` set.
- [ ] Test case: `addPaymentMethod` sets the first method as `default_payment_method`.
- [ ] Test case: `GET /api/mobile/wallet` returns wallet summary and masks provider method details (no raw tokens).
- [ ] Test case: `POST /api/mobile/wallet/payment-methods` rejects missing `provider_payment_method_id` and accepts valid payloads.
- [ ] Test case: `DELETE /api/mobile/wallet/payment-methods/:id` prevents deactivation when method is default or used for auto-renew, and deactivates otherwise.

### Backend — `paymentRoutes` extensions & webhook
- [ ] Test case: `GET /api/payments/sepay/checkout/:id`:
  - Resolves `:id` as `Session.session_id` and builds form fields as before.
  - Resolves `:id` as `Payment.payment_id` for membership and uses the stored amount.
- [ ] Test case: webhook branch for `Session` is unchanged and remains idempotent.
- [ ] Test case: webhook branch for `Payment`:
  - Marks payment `succeeded` and grants membership (or extends if same plan still active).
  - Marks payment `failed` when SePay reports failure and does not touch membership.
  - Is idempotent when payment is already in a terminal state.

### Backend — `AutoRenewService`
- [ ] Test case: skips users without wallets or active wallet methods.
- [ ] Test case: skips users when there is a recent pending/succeeded renewal `Payment`.
- [ ] Test case: creates renewal `Payment` for expiring, auto-renew-enabled memberships and logs a structured info entry.
- [ ] Additional coverage: verifies date-window logic (`daysBefore`) and `limit` parameter behavior.

### Mobile — API client & purchase screen
- [ ] Test case: `initiateSepayMembershipPurchase` calls the correct endpoint and returns parsed `payment_url` and metadata on `success: true`.
- [ ] Test case: `initiateSepayMembershipPurchase` throws when backend returns `success: false` or missing `data`.
- [ ] Test case: `MembershipPurchaseScreen`:
  - Shows error if `membership_id` is missing.
  - Calls the API and resets error state on success.
  - Displays a user-friendly error message when payment initiation fails.

## Integration Tests
**How do we test component interactions?**

- [ ] Integration scenario 1 — **Membership purchase via SePay**:
  - Arrange: user + membership seeded, SePay adapter mocked to always succeed.
  - Act: `POST /api/memberships/:id/purchase-sepay`, then simulate webhook callback with matching `payment_id`.
  - Assert: `Payment` is `succeeded` and `user.membership_plan` is updated with `status: "yes"` and correct `start_date`/`end_date`.

- [ ] Integration scenario 2 — **Wallet + auto-renew configuration**:
  - Arrange: user with membership and wallet payment method; call `PATCH /api/mobile/wallet/auto-renew` with `enabled: true`.
  - Assert: wallet and user membership auto-renew flags are set; subsequent `runAutoRenewForExpiringMemberships` call creates renewal `Payment`.

- [ ] API endpoint tests:
  - [ ] `GET /api/mobile/wallet` and `POST/DELETE /api/mobile/wallet/payment-methods` enforce authentication and role (`user`).
  - [ ] `POST /api/payments/auto-renew/run` is only accessible to admin users and returns a structured summary object.

- [ ] Integration scenario 3 — **Failure modes**:
  - [ ] SePay webhook reports failure for a membership `Payment` → `Payment.status = "failed"`, membership unchanged.
  - [ ] Auto-renew job attempts to renew with an invalid/disabled method → renewal is skipped and logged; no new `Payment` created.

## End-to-End Tests
**What user flows need validation?**

- [ ] User flow 1: Mobile user selects a membership plan, confirms purchase, is redirected to SePay, completes payment, and subsequently sees an **active membership** in the Account tab.
- [ ] User flow 2: Mobile user enables auto-renew in the wallet UI (once implemented), and membership is automatically extended near expiry without manual payment, visible in the app.
- [ ] Critical path testing:
  - [ ] Regression test to ensure existing parking session SePay payments still behave as before (no regression from the shared webhook changes).

## Test Data
**What data do we use for testing?**

- Use existing backend test fixtures/patterns from `backend/__tests__` (e.g. session + SePay webhook tests) as templates for:
  - Creating users and memberships with known IDs and prices.
  - Seeding wallets and wallet payment methods.
- For mobile tests, reuse any existing testing utilities and mock `authorizedFetch` to avoid real network calls.

## Test Reporting & Coverage
**How do we verify and communicate test results?**

- Backend:
  - Run `npm test -- --coverage` from `backend` and ensure new files (`Payment`, `Wallet`, `WalletPaymentMethod`, `SepayMembershipService`, `WalletService`, `AutoRenewService`, webhook extensions) are at or near 100% coverage.
- Mobile:
  - Run `npm test` or `pnpm test` (depending on workspace conventions) and ensure the new tests for `api/memberships.ts` and membership `purchase` screen are green.
- Document coverage gaps (if any) here with rationale (e.g. branches depending on SePay behaviors that are hard to simulate).

## Manual Testing
**What requires human validation?**

- End-to-end payments in a real or sandbox environment:
  - Confirm SePay checkout page renders and accepts payments.
  - Verify successful payment results in membership activation within a reasonable time.
- Wallet & auto-renew UX (once UI is implemented):
  - Adding/removing payment methods behaves as expected and respects constraints (cannot delete active auto-renew method).
  - Auto-renew toggle is clear and reversible from the user’s perspective.

## Performance Testing
**How do we validate performance?**

- Spot-check that membership purchase and wallet API calls respond within acceptable latency under normal load (e.g. < 500ms median).
- For auto-renew job, verify that scanning and creating payments for a batch of users completes within a reasonable window and does not overload SePay (may require coordination with SePay sandbox limits).

## Bug Tracking
**How do we manage issues?**

- Track any payment, wallet, or auto-renew-related bugs under a dedicated label (e.g. `payments`, `membership-auto-renew`).
- When bugs are found, add regression tests in the appropriate unit or integration suite and reference them here for traceability.

