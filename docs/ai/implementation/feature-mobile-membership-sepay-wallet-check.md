---
phase: implementation
title: Check Implementation — Mobile Membership Sepay Gateway & Wallet
description: Comparison of implementation against design and requirements; deviations, gaps, and recommended next steps.
---

# Check Implementation — feature-mobile-membership-sepay-wallet

**Date:** 2025-03-15  
**Scope:** Backend (payment, wallet, webhook, auto-renew) and mobile (auth, membership, History tab) for Sepay membership and wallet.

---

## 1. Design & requirements summary

### Requirements (key points)
- Integrate Sepay for mobile membership purchase; wallet for stored payment methods; auto-renewal with consent.
- Secure, auditable, resilient (idempotent, no plaintext sensitive data).
- Edge cases: delayed/retried webhooks, user cancels, auto-renew failures, method removed while configured.

### Design (key architectural decisions)
- **SepayService**: encapsulate Sepay API (create payment, retrieve, validate webhook). **Implementation**: `SepayAdapter` (checkout URL/form, verifyWebhook) + `SepayMembershipService` (create membership payment). Naming differs; adapter is thin wrapper; no separate `retrievePayment` for reconciliation.
- **WalletService** + **MembershipPurchaseService**: wallet CRUD, membership purchase orchestration, idempotency. **Implementation**: `WalletService` + `WalletController`; membership purchase in `MembershipController.initiateSepayMembershipPurchase` + `SepayMembershipService`; webhook and membership grant in `paymentRoutes` (no separate MembershipPurchaseService class).
- **Webhook**: validate signature, map events to payment status, trigger membership grant idempotently. **Implementation**: `POST /api/payments/webhook` (not `/api/webhooks/sepay`); signature via `SepayAdapter.verifyIpnSecretKey`; membership branch idempotent and includes out-of-order protection (older payment does not overwrite newer plan).
- **Data models**: Payment, Wallet, WalletPaymentMethod; User extended with auto_renew and wallet_payment_method. **Implementation**: Models align (Payment has payment_id, type one_time|renewal, status, provider fields; Wallet has auto_renew_membership; User has membership_plan.auto_renew_enabled, wallet_payment_method).

---

## 2. API and route alignment

| Design | Implementation | Status |
|--------|----------------|--------|
| `POST /api/mobile/memberships/:planId/purchase` | `POST /api/memberships/:id/purchase-sepay` | **Deviation** — Different path (`/api/memberships` not `/api/mobile/memberships`). Intent and auth (user JWT) match. Planning doc explicitly uses purchase-sepay. |
| `GET /api/mobile/wallet` | `GET /api/mobile/wallet` | Aligned |
| `POST /api/mobile/wallet/payment-methods` | `POST /api/mobile/wallet/payment-methods` | Aligned |
| `DELETE /api/mobile/wallet/payment-methods/:id` | `DELETE /api/mobile/wallet/payment-methods/:id` | Aligned |
| `PATCH /api/mobile/wallet/auto-renew` | `PATCH /api/mobile/wallet/auto-renew` | Aligned |
| `POST /api/webhooks/sepay` | `POST /api/payments/webhook` | **Deviation** — Existing payments route extended for SePay; planning doc states "extend existing /api/payments/webhook". Acceptable. |

---

## 3. File-by-file comparison

### Backend

| Component | Design intent | Implementation | Notes |
|-----------|---------------|----------------|-------|
| **SepayAdapter** | SepayService: create payment, validate webhook | Checkout URL/form fields, verifyWebhook (X-Secret-Key), session vs membership copy (orderDescription, customData) | Matches. No `retrievePayment` — reconciliation not implemented (design NFR: "periodic reconciliation"). |
| **SepayMembershipService** | MembershipPurchaseService.createSepayPayment | createMembershipPayment: Payment doc + membership-specific checkout URL; payment method from config `membership_payment_method` (default `qr`) | Matches; method now configurable. |
| **paymentRoutes** | Webhook: validate, update payment, grant membership idempotently | Session branch + Payment branch; idempotent terminal states; out-of-order guard (older payment does not overwrite newer plan) | Aligned + extra protection. Checkout :id as Session or Payment with correct copy. |
| **Payment model** | status, provider, provider_payment_id, etc. | payment_id, user_id, membership_plan, amount, currency, type, status, provider, provider_payment_id, wallet_payment_method, save_payment_method, error_* | Aligned. |
| **Wallet / WalletPaymentMethod** | wallet_id, user_id, default_payment_method, auto_renew_*, methods with provider token, label, status | Implemented as per design; Wallet has auto_renew_membership (ref) | Aligned. |
| **User** | membership + auto_renew_enabled, wallet_payment_method_id | membership_plan (status, plan, dates) + auto_renew_enabled, wallet_payment_method on membership subdoc | Aligned. |
| **WalletService** | getOrCreate, addPaymentMethod, mask sensitive data | getOrCreateWalletForUser, addPaymentMethod, listPaymentMethods, markMethodInactive; API returns id, provider, label, status only | Aligned. |
| **AutoRenewService** | Scan expiring + auto_renew, create renewal payment | runAutoRenewForExpiringMemberships(daysBefore, limit); uses user.membership_plan.wallet_payment_method or wallet.default_payment_method; skips if recent pending/succeeded renewal | Aligned. |

### Mobile

| Component | Design / requirements | Implementation | Notes |
|-----------|------------------------|----------------|-------|
| **Auth (auth.ts)** | Secure tokens, refresh to avoid re-login | setTokenRefreshedCallback, refreshSession, 401-only logout; tokens persisted on refresh | Aligned with UX decisions (see implementation doc). |
| **useAuth** | Session and user data for UI | 7-day inactivity (last_activity_at), user from refresh on start + GET user on app foreground; no refresh on every tab focus | Aligned. |
| **Membership purchase** | Initiate Sepay, open URL, membership applied after webhook | initiateSepayMembershipPurchase → payment_url; open in browser; overview/plans use user from context | Aligned. |
| **History tab** | Available when user has bought membership | hasMembership = (membership_plan.status === 'yes') \|\| (rfid_cards.length > 0) | Aligned with stated product rule (membership once or rfid fallback). |
| **Membership overview** | Show current plan, dates | Derives from user; fetches plan list only for name; no duplicate GET /users/:id | Aligned. |

---

## 4. Security and NFRs

| Requirement | Implementation | Status |
|-------------|-----------------|--------|
| No plaintext card/bank details | Only provider_payment_method_id, label stored | Met |
| Webhook signature validation | SepayAdapter.verifyIpnSecretKey (constant-time) | Met |
| Ownership (wallet/payment methods) | WalletController uses req.user.id; wallet by user_id | Met |
| Idempotent membership updates | Payment terminal states not re-applied; out-of-order guard | Met |
| Auto-renew admin-only trigger | POST /api/payments/auto-renew/run with requireAdmin | Met |

---

## 5. Gaps and deviations

### Minor / accepted
- **API path**: Purchase is `/api/memberships/:id/purchase-sepay` not `/api/mobile/memberships/:planId/purchase`. Documented in planning and backend handoff; mobile uses it. No change required.
- **Webhook path**: `/api/payments/webhook` instead of `/api/webhooks/sepay`. Intentional reuse of existing route. No change required.
- **Service naming**: SepayAdapter + SepayMembershipService vs design “SepayService” + “MembershipPurchaseService”. Responsibilities match; naming is acceptable.

### Gaps to consider
1. **Reconciliation**: Design mentions “periodic reconciliation (e.g. re-fetch payment status by ID)”. No `retrievePayment` or reconciliation job found. **Recommendation**: Log as future improvement unless product requires it for launch.
2. **Tests for new behaviour**: Testing doc lists unit tests for webhook Payment branch (idempotent, grant/extend, fail). Existing webhook tests cover Session and some Payment cases; **out-of-order** (newer plan not overwritten by older payment) is not yet in tests. **Recommendation**: Add a test that sends two webhooks (newer then older) and asserts membership stays on newer plan.
3. **GET /api/payments/sepay/checkout/:id with Payment :id**: Testing doc asks for a test that :id as Payment.payment_id uses stored amount. Not verified in test file. **Recommendation**: Add test or confirm in integration suite.

---

## 6. Missing tests (from testing strategy)

- [ ] SepayMembershipService: create Payment + URL; throws when not configured / membership missing / invalid wallet method.
- [ ] WalletService/Controller: getOrCreate, addPaymentMethod, GET wallet masks data, DELETE constraints.
- [ ] paymentRoutes webhook Payment: succeed → grant; fail → no grant; idempotent; **out-of-order (older payment does not overwrite)**.
- [ ] AutoRenewService: skip no wallet/method, skip recent payment, create renewal and log.
- [ ] Mobile: initiateSepayMembershipPurchase contract; purchase screen error/success (if not already covered).

---

## 7. Recommended next steps

1. **Add webhook test for out-of-order protection**: Ensure when a second webhook (older payment, different plan) arrives after the first (newer plan), membership is not updated and response is 200.
2. **Optional**: Add unit test for GET checkout when `:id` is a Payment (membership) to lock in behaviour and description/custom_data.
3. **Run existing test suite**: `npm test` in backend (and mobile if applicable); fix any regressions.
4. **Document API path deviation** in design or handoff: purchase endpoint is `/api/memberships/:id/purchase-sepay` (and optionally that webhook is under `/api/payments/webhook`).
5. **Milestone 5**: Security, logging, audit trails validation and “/review-design passed” remain in planning; address when closing the feature.

---

## 8. Next command guidance

- **If major design issues are found**: Go back to `/review-design` or `/execute-plan`.  
- **If aligned**: Continue to `/writing-test`.

**Conclusion:** Implementation is **aligned** with design and requirements for the in-scope behaviour. Remaining work is mainly **tests** (out-of-order webhook, optional checkout :id as Payment) and **optional** reconciliation and design-doc path updates. Proceed to **`/writing-test`** to add the missing test cases and improve coverage.
