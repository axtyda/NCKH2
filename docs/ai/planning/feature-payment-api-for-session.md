---
phase: planning
title: Project Planning — Payment API for Session
description: Task breakdown for real payment handling in session flow
---

# Project Planning — Payment API for Session

## Progress & status (last updated)

**Current state:** **SePay gateway integration is wired end-to-end and passing sandbox tests.** Payment Service, SePay-backed gateway adapter, Cash Drawer Service, and the SePay webhook endpoint are implemented. `SessionController.processPayment` initiates SePay payments and returns a `payment_url`; the SePay webhook marks `Session.bill.status = 'paid'` and stores a `receipt` with `provider: 'sepay'` and `confirmed_via: 'webhook'`. Atomic exit flow remains the primary way to complete sessions and open the gate after payment.

**Risks/blockers:** No functional blockers at this time. Remaining risks are around production configuration (SePay credentials, webhook URL, and return URLs) and monitoring for webhook failures or mismatched amounts.

**Upcoming focus:** Harden production readiness: finalize env configuration for production, update Postman integration tests to assert SePay flows, and add monitoring/alerts for failed or delayed webhooks.

**Scope/timeline:** No change. All three phases complete.

### Task status

| Group | Tasks | Notes |
|-------|--------|------|
| **Done** | 1.1–1.4, 2.1–2.4, 3.1–3.3 | Phase 1–3 implemented and documented. |
| **In progress** | *(none)* | — |
| **Blocked** | *(none)* | — |
| **Not started** | *(none)* | — |
| **Newly discovered** | ND.1–ND.3 | Hardening and operational follow-ups. |

**Next 2–3 actions:** (1) Update automated and Postman tests to cover SePay initiate → pay → webhook → atomic exit flow. (2) Define and document production SePay configuration (merchant IDs, secrets, return URLs, webhook URL) and a rollout checklist. (3) Add basic monitoring/log review around `/api/payments/webhook` to catch signature/amount mismatches and duplicate callbacks.

---

## Newly Discovered Work

- [ ] **ND.1 — Testing:** Update automated tests and the `Session Payment – Integration` Postman collection to cover SePay initiate → pay → webhook → atomic exit flow, including idempotency and error cases.
- [ ] **ND.2 — Production config & rollout:** Document and apply production SePay configuration (merchant IDs, secrets, `SEPAY_ENV`, `SEPAY_RETURN_URL`, webhook URL) and create a deployment/rollback checklist.
- [ ] **ND.3 — Monitoring & alerts:** Add minimal monitoring/log review or alerts around `/api/payments/webhook` and payment-related logs to surface signature/amount mismatches, failed webhooks, and unexpected payloads.

---

## Milestones
**What are the major checkpoints?**

- [x] **M1:** Payment Service + SePay payment gateway adapter (initiate + webhook verification); webhook endpoint implemented; session updated when webhook confirms; cash drawer service and confirmation step in place.
- [x] **M2:** Kiosk-compatible flow (initiate → redirect → webhook) and cash drawer flow documented and tested; idempotency (session + webhook) and error handling verified.
- [x] **M3:** Documentation and deployment notes (env vars, payment gateway config, webhook URL, cash drawer semantics) complete; ready for production use.

## Task Breakdown
**What specific work needs to be done?**

### Phase 1: Foundation
- [x] **Task 1.1:** Define payment service interface: initiate (card/QR → return SePay payment URL), confirm cash (cash drawer validation), and result shapes (payment_url, success, transaction_id, gateway_response).
- [x] **Task 1.2:** Create Payment Service: validates method; for card/QR → call SePay-backed payment gateway adapter to build payment URL (initiate only); for cash → call Cash Drawer Service to validate confirmation (`cash_drawer_confirmed`, etc.) then allow marking paid.
- [x] **Task 1.3:** Implement payment gateway adapter using SePay’s official SDK or API: instantiate from env; build payment URL; verify webhook or callback signature; map results to our receipt shape. Env: SePay-specific gateway configuration variables.
- [x] **Task 1.4:** Implement Cash Drawer Service: require `payment_data.cash_drawer_confirmed` (and optionally `confirmed_by` / drawer ref); reject cash payment without it; no “record-only” cash.

### Phase 2: Integration with Session and Webhook
- [x] **Task 2.1:** Refactor `SessionController.processPayment`: for card/QR call Payment Service to initiate (return payment gateway URL to client); for cash call Payment Service to confirm (cash drawer); only mark session paid for cash here; for card/QR session is marked paid in webhook handler.
- [x] **Task 2.2:** Add webhook endpoint (e.g. `POST /api/payments/webhook`): verify via payment gateway adapter, find session by ref, validate amount, set bill paid and receipt; respond 200; idempotent by gateway transaction id.
- [x] **Task 2.3:** Extend `Session.bill.receipt` with optional `provider`, `gateway_transaction_id`, `gateway_status`, `confirmed_via` (`webhook` \| `cash_drawer`); keep backward compatibility.
- [x] **Task 2.4:** Server-side amount validation: in webhook and for cash confirm, ensure amount matches `session.bill.amount`; return 400 or 4xx on mismatch.

### Phase 3: Kiosk, Errors, and Docs
- [x] **Task 3.1:** Document payment API for kiosks: initiate flow (get payment gateway URL, redirect user), webhook (no client call—the gateway calls us), cash drawer (`payment_data.cash_drawer_confirmed`), `idempotency_key` for initiate, error codes and retry.
- [x] **Task 3.2:** Error handling: initiate failures (e.g. gateway down) return 502/503; webhook or callback signature invalid → 400 and do not update session; duplicate webhook → 200 idempotent; cash without confirmation → 400.
- [x] **Task 3.3:** Deployment notes: payment gateway env vars, public webhook URL for gateway config, cash drawer semantics; optional feature flag to disable gateway (e.g. return “not configured” for card/QR).

## Dependencies
**What needs to happen in what order?**

- Task 1.1–1.4 before 2.1 (Payment Service, gateway adapter implementation, and Cash Drawer Service must exist before controller and any future webhook).
- Task 2.1 (controller) and 2.2 (webhook) can be done in parallel once 1.x is done; 2.3–2.4 with or after 2.1/2.2.
- Task 3.x after Phase 2; 3.1 depends on final API and webhook behavior.

## Timeline & Estimates
**When will things be done?**

- Phase 1: ~2–3 days (interface + service + one adapter).
- Phase 2: ~1–2 days (controller refactor + receipt extension + validation).
- Phase 3: ~1 day (docs, error handling, deployment notes).
- Buffer: 0.5–1 day for gateway quirks and testing.

## Risks & Mitigation
**What could go wrong?**

- **SePay API changes or sandbox limitations:** Mitigation: use SePay’s official SDK or documented API so URL and signature logic stay aligned; keep SePay logic behind an adapter interface; document SePay sandbox vs production config.
- **Double charge / duplicate webhook:** Mitigation: webhook handler idempotent by gateway transaction id; do not update session twice for same callback.
- **Cash drawer abuse:** Mitigation: require explicit confirmation; optionally tie to operator or drawer session for audit.
- **Kiosk compatibility:** Mitigation: initiate returns URL; kiosk redirects; webhook updates session; document flow and test with kiosk client.

## Resources Needed
**What do we need to succeed?**

- SePay merchant account and sandbox credentials; ability to configure webhook (notify) URL in the SePay dashboard or configuration portal.
- Access to SessionController, Session model, and existing payment tests for refactor; tests for webhook and cash drawer flows.
