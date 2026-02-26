---
phase: requirements
title: Requirements — Payment API for Session
description: Real payment handling for parking session bills; compatible with kiosk (IoT) devices
---

# Requirements — Payment API for Session

## Problem Statement
**What problem are we solving?**

- The session feature accepts multiple payment methods (card, cash, qr, nfc, visa, local_bank) but has **no actual payment handling**: payment is recorded via a simple API POST without any payment gateway integration.
- Sessions are currently “completed” by the backend marking the bill as paid and storing a synthetic `transaction_id`; no real money movement or gateway confirmation occurs.
- A first iteration has introduced a **payment service, abstract gateway adapter, and cash drawer flow**, but **no concrete external gateway is wired in yet**—gateway-based methods (card/QR, etc.) still fail with “payment gateway is not configured”.
- **Affected:** Parking lot management system operators, customers paying at exit, and kiosk (IoT) devices that need to collect real payments (card/QR/cash) and have the backend confirm or record them in a way that supports reconciliation and auditing.
- **Current workaround:** There is no automated workaround; sessions are marked paid without real gateway or cash confirmation, which limits reconciliation and auditability.

## Goals & Objectives
**What do we want to achieve?**

- **Primary:** Integrate real payment handling so that when a customer pays a session bill (card, QR, or cash), the system can optionally validate or confirm payment via an external payment gateway (or clearly record cash) and keep session flow and idempotency intact.
- **Primary:** Keep the existing session API contract (POST payment, exit flow) and extend it so that kiosks and operator UIs can pass gateway-specific payloads and receive a consistent success/failure response.
- **Primary (this requirement):** Implement **SePay** as the concrete external gateway behind the existing payment service + adapter so that card/QR flows work end-to-end (initiate → SePay hosted page → webhook → session paid) without redesigning the session API.
- **Secondary:** Prepare the backend for a pluggable external payment gateway for card/QR so that one end-to-end flow is possible in the future without redesigning the session API (other providers can still be added later via the adapter abstraction).
- **Cash:** Cash requires **physical accountability** (cash drawer), not just a database record—e.g. operator confirms cash received and/or cash drawer reconciliation step.
- **Gateway confirmation:** Use **webhook/callback** from the gateway so that the session is updated when the gateway confirms payment (async flow), not only at API call time.
- **Non-goals:** Building a full POS; replacing the existing session lifecycle (entry → bill → payment → complete); supporting multiple external gateways in v1/MVP.

## User Stories & Use Cases
**How will users interact with the solution?**

- As a **parking lot management system**, I want **my customers to be able to pay their bill** (card, QR, or cash) so that revenue is collected and sessions can be completed with a proper payment record.
- As a **kiosk (IoT) device** at exit, I want to **initiate payment** (e.g. open a hosted payment page so the driver pays at the kiosk); the backend marks the session paid when it receives the gateway webhook, and then I can call complete/exit so that the driver can leave.
- As an **operator** at a booth, I want to **confirm cash payments via a cash drawer step** (physical accountability) or **card/QR via gateway** so that revenue is accountable and sessions are marked paid only when money is confirmed.
- **Edge cases:** Gateway timeout or failure (session remains unpaid until webhook confirms or client retries); duplicate webhook (idempotency by gateway transaction_id); kiosk offline then online (retry or webhook delivered later); cash drawer tally vs session receipt reconciliation.

## Success Criteria
**How will we know when we're done?**

- External payment gateway support is abstracted behind a payment service and adapter: when configured, client/kiosk initiates payment; the gateway sends a **webhook** to our backend on success/failure; backend validates the webhook, updates session (marks bill paid, stores receipt), and responds to the webhook so no double processing.
- Session payment endpoint supports **cash drawer** flow: cash payment is confirmed only after a physical-accountability step (e.g. operator confirms cash received / cash drawer closed or tallied), not just a bare “record cash” POST. Exact UX and API for cash drawer (e.g. confirm per session vs. drawer session) are defined in design.
- On **webhook validation failure** (e.g. invalid signature, amount mismatch), session remains unpaid and the client can retry (initiate again or use idempotency_key).
- Kiosk devices (role `kiosk`, kiosk_type `payment` or `combined`) can complete the same flow without new role changes; existing RBAC remains sufficient.
- Idempotency: (1) session-level `idempotency_key` for initiate and cash prevents double-processing from the client; (2) webhook (when a gateway is configured) is idempotent by gateway transaction id so duplicate callbacks do not update the session twice. Both are documented.
- Webhook (when a gateway is configured) responds within an acceptable time (e.g. &lt; 5s) so the gateway does not timeout; detailed non-functional requirements are in the design phase.
- Acceptance: A guest session can be paid via the chosen integrated method and then completed; receipt and audit data reflect the actual payment (or explicit cash recording). Receipt stores at least amount, method, transaction_id; for gateway payments also provider and gateway_transaction_id (see design for full shape).
- **SePay-specific acceptance:** With valid SePay sandbox credentials and webhook configured, a kiosk/client can:
  - Call the session payment API with a gateway method and receive a SePay `payment_url`.
  - Complete payment on SePay’s hosted page.
  - Have the SePay webhook update the session to paid exactly once with correct amount and receipt fields.

## Constraints & Assumptions
**What limitations do we need to work within?**

- **Technical:** Existing session API and Session/GuestPayment models should be extended, not replaced. Receipt today has amount, method, transaction_id, createdAt; we may add gateway-specific fields (e.g. provider, gateway_transaction_id).
- **Business:** At most one external gateway is needed for MVP; more can be added later via a provider abstraction.
- **Assumptions:** Kiosks use the same REST API (no change to auth); card/QR go through an external gateway with **webhook** confirmation when configured; **cash** uses a **cash drawer** flow for physical accountability; gateway keys and webhook secret (if any) live in environment/config only.
- **Time/budget:** Not specified; scope bounded by v1/MVP (single gateway, existing API contract).

## Resolved Decisions (from stakeholder input)

- **Payment provider:** The system is designed to support a single external gateway for card/QR in v1 via an adapter, with **SePay** selected as the initial provider. The adapter encapsulates all SePay-specific details (API keys, endpoints, webhook signature verification) so that another provider could be swapped in later without changing the session API.
- **Cash:** Cash requires **physical accountability**—implement a **cash drawer** flow (operator confirms cash received / drawer tally), not just a database-only record.
- **Gateway confirmation:** **Webhook flow**—the payment gateway (when configured) calls our callback URL when payment is completed; we validate the webhook, update the session (mark bill paid, store receipt), and respond. Session is not marked paid on the initial “initiate payment” API call; it is updated when the webhook is received.

## Questions & Open Items
**What do we still need to clarify?**

- None at this time; previous items were resolved in Resolved Decisions above.
