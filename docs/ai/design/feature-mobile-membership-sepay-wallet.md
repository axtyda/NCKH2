---
phase: design
title: System Design & Architecture - Mobile Membership Sepay Gateway & Wallet
description: Define backend architecture, data models, APIs, and integration approach for Sepay payment gateway and wallet for mobile membership purchases and auto-payments.
---

# System Design & Architecture — Mobile Membership Sepay Gateway & Wallet

## Architecture Overview
**What is the high-level system structure?**

- Extend the existing mobile membership backend (user + membership domain) with:
  - A Sepay payment integration layer (service + HTTP client).
  - Payment + wallet domain models (payment intents/charges, wallet payment methods, auto-renewal config).
  - Webhook/API endpoints for Sepay callbacks and payment initiation.
  - A scheduled job/worker for auto-renewal using stored payment methods.

```mermaid
graph TD
  MobileApp["React Native App"] -->|HTTPS + JWT| MembershipAPI["/api/mobile/memberships"]
  MobileApp --> WalletAPI["/api/mobile/wallet"]

  MembershipAPI --> PurchaseSvc["MembershipPurchaseService"]
  WalletAPI --> WalletSvc["WalletService"]

  PurchaseSvc --> SepaySvc["SepayService (HTTP client)"]
  WalletSvc --> SepaySvc

  SepaySvc -->|HTTPS| SepayAPI["Sepay Gateway"]
  SepayAPI -->|Webhooks| WebhookAPI["/api/webhooks/sepay"]

  PurchaseSvc --> UserModel["User (membership fields)"]
  PurchaseSvc --> MembershipModel["Membership Plan"]
  PurchaseSvc --> PaymentModel["Payment / Charge"]
  WalletSvc --> WalletModel["Wallet & PaymentMethod"]

  AutoRenewJob["Auto-Renew Job (cron/worker)"] --> WalletSvc
  AutoRenewJob --> PurchaseSvc
```

- **Key responsibilities**
  - `SepayService`: encapsulate all Sepay API calls, handle signing, retries, and response normalization.
  - `WalletService`: manage wallet payment methods, their linkage to Sepay tokens, and eligibility for auto-renewal.
  - `MembershipPurchaseService`: orchestrate membership purchase and renewal using Sepay payments, ensuring idempotency and consistent membership state.
  - `WebhookAPI`: receive Sepay callbacks, validate signatures, update payment records, and trigger membership updates where appropriate.

## Data Models
**What data do we need to manage?**

- **Payment**
  - `_id`
  - `user_id`
  - `membership_plan_id`
  - `amount`
  - `currency`
  - `type` (e.g. `"one_time" | "renewal"`)
  - `status` (`"pending" | "authorized" | "succeeded" | "failed" | "cancelled"`)
  - `provider` (e.g. `"sepay"`)
  - `provider_payment_id` / reference
  - `provider_payment_method_id` (when using wallet token)
  - `created_at`, `updated_at`
  - `error_code` / `error_message` (for failures)

- **Wallet**
  - `_id`
  - `user_id`
  - `default_payment_method_id` (optional)
  - `auto_renew_enabled` (boolean)
  - `auto_renew_membership_id` (optional; which membership is auto-renewed)
  - `created_at`, `updated_at`

- **WalletPaymentMethod**
  - `_id`
  - `wallet_id`
  - `provider` (`"sepay"`)
  - `provider_payment_method_id` (token or opaque reference from Sepay)
  - `label` (masked description, e.g. card type or account nickname — non-sensitive)
  - `status` (`"active" | "inactive" | "expired"`)
  - `created_at`, `updated_at`

- **Auto-Renewal linkage**
  - Existing `User` membership field extended with:
    - `auto_renew_enabled` (boolean)
    - `wallet_payment_method_id` (optional reference used for renewal).

> Exact implementation may reuse existing membership models; these structures describe the additional fields needed for Sepay + wallet.

## API Design
**How do components communicate?**

- **Mobile membership purchase (Sepay-backed)**
  - `POST /api/mobile/memberships/:planId/purchase`
    - Auth: user JWT.
    - Body:
      - `use_wallet_method_id?: string` (if paying with stored method).
      - `save_payment_method?: boolean` (if true and provider supports it, create wallet method).
    - Behavior:
      - Validates plan and user.
      - Delegates to `MembershipPurchaseService.createSepayPayment(...)`.
      - Returns a client payload appropriate for Sepay flow (e.g. redirect URL, QR code data, or confirmation depending on Sepay API) plus a `payment_id`.

- **Wallet APIs**
  - `GET /api/mobile/wallet`
    - Returns wallet summary and list of non-sensitive payment methods (status, label, id).
  - `POST /api/mobile/wallet/payment-methods`
    - Optional endpoint if we support explicit “add method” flow; likely combines with Sepay tokenization.
  - `DELETE /api/mobile/wallet/payment-methods/:id`
    - Soft-disables a method from future use; refuse if it is the only method used for active auto-renew unless user confirms.
  - `PATCH /api/mobile/wallet/auto-renew`
    - Body: `{ enabled: boolean, membershipId?: string, paymentMethodId?: string }`
    - Controls auto-renew settings linked to the user’s membership.

- **Sepay webhooks**
  - `POST /api/webhooks/sepay`
    - Validates signature and payload.
    - Maps events to payment status updates (e.g. `payment.succeeded`, `payment.failed`).
    - For successful membership-related payments, triggers `MembershipPurchaseService.onPaymentSucceeded(...)` to grant/extend membership if not already processed (idempotent).

- **Auto-renew job**
  - Internal process (cron/worker) that:
    - Scans memberships nearing expiration with `auto_renew_enabled = true`.
    - For each, uses `wallet_payment_method_id` to create a new Sepay payment and process result (synchronously or via webhook).

## Component Breakdown
**What are the major building blocks?**

- **Backend services**
  - `SepayService`
    - Methods like `createPayment`, `createTokenizedPayment`, `retrievePayment`, `validateWebhookSignature`.
  - `WalletService`
    - CRUD operations for wallet + methods, enforcing user ownership.
  - `MembershipPurchaseService`
    - High-level orchestration: create payment record, call `SepayService`, handle idempotency keys, update membership on success.
  - `AutoRenewScheduler` / job handler
    - Runs on schedule, queries eligible memberships, and initiates renewal payments.

- **Data access**
  - Repositories for `Payment`, `Wallet`, `WalletPaymentMethod`, and existing membership entities, following the repository + service pattern from the backend skill.

## Design Decisions
**Why did we choose this approach?**

- Isolate Sepay-specific logic behind `SepayService` so future payment providers can be added without rewriting membership/wallet logic.
- Use explicit `Payment` and `Wallet` models to keep an auditable payment history and traceability from membership events to payment provider IDs.
- Drive membership grants/renewals from webhook-confirmed success events to avoid relying purely on frontend success screens.
- Represent auto-renewal as configuration on the user/membership linked to a wallet payment method, so it is easy to disable, audit, and migrate.
- **Configurable membership checkout method**: The SePay payment method used for membership purchase (e.g. QR vs card) is configurable via runtime config (`membership_payment_method`), so operators can choose the default without code change. Only gateway methods (card, qr, nfc, visa, local_bank) are allowed; invalid values fall back to `qr`.

## Non-Functional Requirements
**How should the system perform?**

- **Performance**
  - Payment creation calls should be fast enough for mobile UX; use efficient HTTP clients and avoid blocking on slow external calls where possible.
  - Auto-renew job should batch queries and avoid N+1 lookups for user/membership/wallet.
- **Security**
  - Never store raw card or bank details; only store Sepay tokens/identifiers.
  - Validate all webhook signatures and ignore unverified events.
  - Enforce strict ownership checks for wallet and payment method operations (user can only manage their own).
- **Reliability**
  - All membership updates triggered by payments must be idempotent (e.g. via idempotency keys and checking existing `Payment` state).
  - Webhook handling should be retry-safe; repeated events should not double-charge or double-extend membership.

