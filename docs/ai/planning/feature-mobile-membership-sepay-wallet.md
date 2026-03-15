---
phase: planning
title: Project Planning & Task Breakdown - Mobile Membership Sepay Gateway & Wallet
description: Plan work for integrating Sepay payment gateway into mobile membership purchase and implementing a wallet with stored payment methods and auto-payment.
---

# Project Planning & Task Breakdown — Mobile Membership Sepay Gateway & Wallet

**Related implementation notes:** UX, auth, and History tab behaviour are documented in `docs/ai/implementation/feature-mobile-membership-sepay-ux-auth.md` (SePay checkout copy for membership vs session, webhook out-of-order protection, token/session and user-data flow, History tab visibility).

## Milestones
**What are the major checkpoints?**

- [x] Milestone 1: Sepay backend integration scaffolded (service, configs, sandbox connection verified, core models and membership payment service created).
- [x] Milestone 2: Membership purchase flow using Sepay (one-time payment) wired from mobile to backend (mobile `purchase` screen now calls `/api/memberships/:id/purchase-sepay` and opens the SePay payment URL).
- [x] Milestone 3: Wallet + stored payment method support implemented on backend with mobile-facing APIs (ready for mobile wallet UI to consume).
- [x] Milestone 4: Auto-renewal job implemented and tested end-to-end (happy path + failure handling via SePay webhook + membership extension).
- [ ] Milestone 5: Security, logging, and audit trails validated; testing docs updated and `/review-design` passed.

## Task Breakdown
**What specific work needs to be done?**

### Phase 1: Foundation
- [ ] Task 1.1: Confirm Sepay API docs, supported flows (tokenization, webhooks, recurring payments) and configure sandbox credentials via environment variables/secrets.
- [ ] Task 1.2: Implement `SepayService` HTTP client with basic operations (create payment, get payment status, verify webhook signature) and unit tests.
- [x] Task 1.3: Define and migrate backend data models for `Payment`, `Wallet`, and `WalletPaymentMethod` (including indexes for user and status), and extend `User.membership_plan` with auto-renew fields plus `SepayMembershipService` for membership payments.

### Phase 2: Core Features
- [x] Task 2.1: Implement dedicated endpoint to initiate SePay-backed membership purchase that creates `Payment` records and returns a client-facing payload (payment_id + redirect URL / QR / etc.).
- [x] Task 2.2: Extend existing `/api/payments/webhook` SePay handler to support membership `Payment` records (in addition to sessions), update payment status, and grant/extend memberships on success in an idempotent way.
- [x] Task 2.3: Implement `WalletService` plus `GET /api/mobile/wallet`, `POST /api/mobile/wallet/payment-methods`, and `DELETE /api/mobile/wallet/payment-methods/:id` for managing methods (non-sensitive data only).
- [x] Task 2.4: Extend membership model to support `auto_renew_enabled` and linkage to a `wallet_payment_method_id` and implement `PATCH /api/mobile/wallet/auto-renew`.

### Phase 3: Integration & Polish
- [x] Task 3.1: Implement auto-renewal job/worker that scans for memberships close to expiration with auto-renew enabled and initiates Sepay payments using wallet methods.
- [x] Task 3.2: Add structured logging and monitoring for payment and wallet flows (including webhook events and auto-renew outcomes).
- [x] Task 3.3: Hardening: ensure SePay webhook authentication, admin-only auto-renew trigger, and defensive input validation on membership purchase and wallet endpoints.
- [x] Task 3.4: Document backend contracts for the mobile app (`/api/memberships/:id/purchase-sepay`, `/api/mobile/wallet`, `/api/mobile/wallet/payment-methods`, `/api/mobile/wallet/auto-renew`) so the `feature-mobile-membership` implementation can adjust client flows for Sepay initiation, wallet displays, and auto-renew toggles.
- [x] Task 3.5: Make membership checkout payment method configurable via runtime config (`membership_payment_method`: `card` | `qr` | `nfc` | `visa` | `local_bank`, default `qr`); see `backend/lib/configSchema.js` and `SepayMembershipService`.

## Dependencies
**What needs to happen in what order?**

- Sepay sandbox configuration (Task 1.1) is a prerequisite for implementing and testing `SepayService` and related endpoints.
- Data model migrations (Task 1.3) must precede any endpoints that read/write `Payment`, `Wallet`, or `WalletPaymentMethod`.
- Webhook processing (Task 2.2) depends on `SepayService` and the `Payment` model.
- Auto-renewal job (Task 3.1) depends on wallet + auto-renew fields being available and tested.
- Mobile app changes depend on the new backend endpoints being stable and documented.

## Timeline & Estimates
**When will things be done?**

- Foundation (Phase 1): ~2–3 days including migrations and basic service tests.
- Core features (Phase 2): ~4–6 days including purchase flow, webhooks, wallet APIs, and membership linkage.
- Integration & polish (Phase 3): ~3–4 days including auto-renew job, logging/monitoring, and security hardening.
- Buffer for unknowns (Sepay integration quirks, review feedback): ~2 days.

## Risks & Mitigation
**What could go wrong?**

- **Risk**: Sepay may not fully support tokenized recurring payments as expected.
  - **Mitigation**: Design wallet abstraction so that we can gracefully fall back to non-auto-renew flows or switch providers with minimal changes.
- **Risk**: Webhooks may be delayed or occasionally dropped.
  - **Mitigation**: Implement periodic reconciliation (e.g. re-fetch payment status by ID) and ensure webhook handling is idempotent.
- **Risk**: Regulatory or compliance constraints around auto-renewal may require additional user consent flows.
  - **Mitigation**: Keep auto-renew settings explicit and auditable; support quick disable from the mobile UI.

## Resources Needed
**What do we need to succeed?**

- Backend engineer(s) familiar with existing membership and mobile APIs.
- Access to Sepay sandbox and production credentials plus technical documentation.
- Coordination with mobile team for membership purchase UI, wallet management screens, and auto-renew toggle UX.
- Monitoring/logging tools to observe payment and auto-renewal flows in test and production environments.

