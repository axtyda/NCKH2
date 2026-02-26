---
phase: design
title: System Design — Payment API for Session
description: Architecture for real payment handling in session flow; kiosk-compatible
---

# System Design — Payment API for Session

## Architecture Overview
**What is the high-level system structure?**

- The existing session flow (entry → calculate bill → payment → complete) remains. Payment handling is extended by a **payment service** and **SePay adapter**. **Card/QR** use a **webhook flow**: client initiates payment (e.g. redirect or kiosk opens a SePay-hosted page); SePay calls our **webhook URL** when payment is done; we validate the webhook and update the session. **Cash** uses a **cash drawer** flow: operator confirms cash received (physical accountability) before we mark the session paid.

```mermaid
graph TD
  subgraph Clients
    Kiosk[Kiosk / IoT]
    Operator[Operator UI]
  end
  subgraph Backend
    API[Session API]
    Webhook[Payment Webhook]
    SessionCtrl[SessionController]
    PaymentSvc[Payment Service]
    CashDrawer[Cash Drawer Service]
    SepayAdapter[SePay Adapter]
  end
  subgraph External
    SePay[SePay Gateway]
  end
  Kiosk -->|POST payment/exit, initiate| API
  Operator -->|POST payment/exit, cash confirm| API
  API --> SessionCtrl
  SessionCtrl -->|validate session, bill| SessionCtrl
  SessionCtrl -->|initiate or confirm| PaymentSvc
  PaymentSvc -->|card/QR| SepayAdapter
  PaymentSvc -->|cash| CashDrawer
  SepayAdapter -->|build payment URL/params| SePay
  SePay -->|callback POST| Webhook
  Webhook -->|validate, update session| SessionCtrl
  SessionCtrl -->|update Session.bill.receipt| DB[(MongoDB)]
```

- **Key components:** SessionController orchestrates and handles **webhook** requests (SePay callback) and updates the session/DB (after webhook or after cash confirm); Payment Service initiates SePay or delegates cash to Cash Drawer Service; SePay Adapter builds payment URL/params and validates webhook payload; Cash Drawer Service validates confirmation—only then does the controller mark session paid and write receipt to DB.

**Technology stack:** Reuse existing backend (Node.js, Express, MongoDB). **SePay** is the first payment provider; gateway credentials and webhook URL live in environment variables. SePay integration uses the provider’s official REST API or SDK for building payment URLs, verifying browser returns (if used), and verifying webhook callbacks—no custom HMAC or URL construction implemented by us. Webhook handler may live in SessionController or a dedicated PaymentController that calls shared session/payment logic.

## Data Models
**What data do we need to manage?**

- **Session.bill.receipt (extend):** Keep existing fields (amount, method, createdAt, transaction_id). Add optional: `provider` (e.g. `'sepay'`, `'cash'`), `gateway_transaction_id`, `gateway_status`, `gateway_response` (sanitized). For webhook: store when and how the session was confirmed (e.g. `confirmed_at`, `confirmed_via: 'webhook'`).
- **Cash drawer (optional new entity or state):** Support physical accountability—e.g. a “cash confirmation” record or step (operator_id, session_id, amount, confirmed_at) so cash is not marked paid until this step is done. Could be a small collection or an extended receipt field (e.g. `cash_drawer_confirmed_at`, `cash_confirmed_by`). **Semantics:** Either **confirm per session** (one confirmation per session, e.g. `payment_data.cash_drawer_confirmed: true` for that session) or **drawer session** (one drawer “shift” with multiple sessions tallied); exact choice is TBD in implementation; design supports both via optional `confirmed_by` / drawer session id.
- **Config:** Payment gateway credentials and webhook URL (if a gateway is used) are provided via environment variables. Webhook verification uses the gateway’s provided signature or secret mechanism (no custom HMAC logic in our code). No secrets in code.

## API Design
**How do components communicate?**

- **Session payment (initiate / cash confirm):**
  - `POST /api/sessions/:session_id/payment` — body: `method`, `payment_data`, `idempotency_key`.
  - **Card/QR (SePay):** For “initiate” flow, backend (via Payment Service) returns SePay payment URL or params so client/kiosk redirects user to SePay; **session is not marked paid here**. When SePay completes, it calls our **webhook**; we then mark the session paid. Optionally, body can include `action: 'initiate'` to get payment URL only.
  - **Cash:** Request must represent **cash drawer confirmation** (e.g. `payment_data.cash_drawer_confirmed: true` and optionally `confirmed_by` / drawer session id). Backend (Cash Drawer Service) validates and only then marks session paid—no “record-only” without confirmation.
- **Webhook (SePay callback):**
  - New endpoint: `POST /api/payments/webhook/sepay` (or similar). SePay sends callback with transaction result; we verify its signature/mechanism, find session (e.g. by reference we passed to SePay such as session_id or stored order id), validate amount, then update session: set bill paid, store receipt (provider, gateway_transaction_id, etc.). Response: **200** on success so SePay does not retry. **On validation failure** (invalid signature, amount mismatch, session not found): respond **4xx**, do not update session, so the session stays unpaid and the client can retry (initiate again or use idempotency_key). Idempotency: the same SePay transaction id is processed only once (return 200 on duplicate without re-applying).
- **Request/response (examples):**
  - **Initiate (card/QR):** Response `200` — `{ message, data: { payment_url, session_id, provider: "sepay" } }` (client redirects user to `payment_url`). Session not marked paid.
  - **Cash confirm:** Response `200` — `{ message, data: { session_id, bill } }`; session marked paid. Request must include `payment_data.cash_drawer_confirmed: true`.
  - **Webhook failure:** Response `400` or `4xx` — session unchanged; client can retry initiate.
- **Exit flow:** For normal operations (kiosk or operator), use the **atomic exit flow** endpoint (see implementation) that calculates the bill (if needed), ensures `bill.status === 'paid'` (via membership, cash drawer, or SePay webhook), marks the session `complete`, and decrements lot capacity in one call. The older simple `complete/exit` endpoint remains available as an **override** that admin/operator UIs can use in emergency or manual-resolution cases (e.g. lost card, disputes), but is not the primary path for kiosk exits.
- **Authentication:** Session endpoints unchanged (kiosk/admin). Webhook endpoint is **unauthenticated** from client perspective but **must verify SePay’s signature or secret mechanism**; consider IP allowlist or secret in URL for extra safety.

## Component Breakdown
**What are the major building blocks?**

- **SessionController (existing):** Validates session_id, unpaid bill, idempotency. For payment: calls Payment Service to **initiate** SePay (returns URL) or to **confirm cash** (cash drawer); does not mark session paid for card/QR until webhook is received. Exposes or delegates to **webhook handler** that updates session when SePay callback arrives.
- **Payment Service (new):** Input: session, method, payment_data. For **card/QR**: call SePay Adapter to build payment URL/params (initiate); return URL to client. For **cash**: call Cash Drawer Service to validate confirmation and then mark session paid (physical accountability).
- **SePay Adapter (new):** Thin wrapper around SePay’s official SDK or REST client. It uses configuration from env (API keys, merchant id, base URL, webhook secret/signing key). **Build URL:** create a hosted payment session or URL using SePay’s API. **Verify webhook:** verify the callback payload/signature and map the result to our normalized shape (success, transaction_id, gateway_response). Optional: verify browser return URLs if we expose a return page. Used by Payment Service (initiate) and by webhook handler (confirm).
- **Cash Drawer Service (new):** Validates that cash payment includes a confirmation step (e.g. payment_data.cash_drawer_confirmed and optionally operator/drawer id). Only then returns success and allows controller to set receipt and bill.status = paid. No “record-only” cash without this.
- **Webhook handler (new):** POST endpoint for SePay webhook/callback. Verify signature (via SePay adapter), find session by ref, validate amount, update session (bill paid, receipt), respond 200. Idempotent by gateway transaction id.
- **Kiosk:** For card/QR: kiosk gets payment URL from POST payment (initiate), opens SePay; after customer pays, SePay hits our webhook and we update session. For cash: kiosk sends cash drawer confirmation in payment_data when operator confirms.

## External Gateway Reference
**How would an external gateway be integrated?**

- The design assumes a single external payment gateway for v1, abstracted behind a gateway adapter that:
  - Builds hosted payment URLs/params for initiate calls.
  - Verifies signatures and parses webhook callbacks.
  - Maps gateway-specific fields into our normalized `GatewayPaymentResult` / receipt shape.
- For this feature, **SePay** is the concrete v1 provider behind that adapter. The adapter shape and the session API are intentionally generic so that another provider (e.g. a different bank gateway or wallet) could be plugged in later without changing the session API or core payment logic.

## Design Decisions
**Why did we choose this approach?**

- **External gateway via adapter:** Single provider for v1 is sufficient; the adapter pattern allows adding others later without changing the session API. Implementation can choose a concrete provider (e.g. bank gateway, wallet) when needed.
- **Webhook for gateway:** Session is updated when the gateway confirms payment (async), not at “initiate” time—avoids marking paid before money is received; handles slow redirects and kiosk flows.
- **Cash drawer:** Cash requires physical accountability; we do not mark session paid on a bare “method: cash” POST. Require explicit confirmation (e.g. cash_drawer_confirmed) so operators reconcile drawer and session receipts.
- **Idempotency:** For session API, `idempotency_key` still prevents double initiate. For webhook, process each SePay transaction id only once (store processed transaction ids or check receipt.gateway_transaction_id).

**Alternatives considered:**
- **Synchronous gateway confirm vs webhook:** We chose webhook so the session is only marked paid after the gateway confirms; avoids marking paid on timeout or client disconnect; supports kiosk and redirect flows where the user may not return to our app immediately.
- **Record-only cash vs cash drawer:** We chose cash drawer (physical accountability) so cash is not marked paid without operator/drawer confirmation; improves reconciliation and audit.
- **Webhook in SessionController vs PaymentController:** Either is valid; webhook handler may live in SessionController (same module as session payment) or in a dedicated Payment controller that updates session; implementation chooses one and keeps routing consistent.

## Non-Functional Requirements
**How should the system perform?**

- **Performance:** Initiate payment (build gateway URL when configured) should be fast (&lt; 1s). Webhook handler must respond quickly (&lt; 5s) so the gateway does not timeout; do heavy work (e.g. notifications) async if needed.
- **Security:** Gateway secrets in env only; **webhook must verify gateway signature** before updating session; do not log full card or sensitive payloads; validate amount in webhook against session.bill.amount.
- **Reliability:** Session is marked paid only when (1) webhook received and signature valid and amount match, or (2) cash drawer confirmation present. On **webhook validation failure** (invalid signature, amount mismatch), respond with 4xx and do not update session so the client can retry (initiate again or idempotency_key). On duplicate webhook (same transaction id), return 200 idempotently without re-applying. Do not mark paid on initiate only.
