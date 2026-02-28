---
phase: implementation
title: Implementation Guide — Payment API for Session
description: Technical implementation notes for real payment handling in session flow
---

# Implementation Guide — Payment API for Session

## Development Setup
**How do we get started?**

- Prerequisites: existing backend (Node, Express, MongoDB); **SePay** merchant/sandbox account and credentials.
- **SePay integration:** Uses the official NodeJS SDK `sepay-pg-node` (already listed in `backend/package.json`) to create hosted payment sessions/URLs and to query or verify orders. Avoid implementing custom HMAC or URL construction.
- Environment (for each developer or environment):
  - Add SePay env vars (see `backend/.env.example` for the full list):
    - `SEPAY_MERCHANT_ID`, `SEPAY_SECRET_KEY`
    - `SEPAY_ENV` (`sandbox` or `production`)
    - Optional: `SEPAY_BASE_URL`, `SEPAY_WEBHOOK_SECRET`, `SEPAY_RETURN_URL`
  - Ensure `BASE_URL` in `.env` points at the backend base URL (e.g. `http://localhost:3000`), used to construct the SePay redirect URL.
  - Expose a public URL for local testing (e.g. `ngrok http 3000`) and set that host as the webhook URL in the SePay dashboard: `https://<your-host>/api/payments/webhook`.
- **First admin:** Run `node scripts/seedAdmin.js` from `backend/` if needed for session tests.

### Quick start for new team members

1. Clone the repo and `cd backend`.
2. Copy `.env.example` to `.env` and fill in:
   - Core app settings (`MONGODB_URI`, `PORT`, `JWT_SECRET`, etc.).
   - SePay settings: `SEPAY_MERCHANT_ID`, `SEPAY_SECRET_KEY`, `SEPAY_ENV=sandbox`, `BASE_URL`, and optionally `SEPAY_RETURN_URL`.
3. Start a tunnel for local webhooks, e.g. `ngrok http 3000`, and configure the SePay sandbox webhook to `https://<ngrok-host>/api/payments/webhook`.
4. Run `npm install` and then `npm start` in `backend/`.
5. Use the **Session Controller – Entry→Exit Flows** Postman collection to create a guest session + bill, then **Session Payment – Integration** to:
   - Initiate SePay payment (get `payment_url`),
   - Open `payment_url` in a browser and use SePay’s “Giả lập thanh toán” sandbox flow,
   - Verify that the webhook marks `session.bill.status = 'paid'` and that atomic exit flow can complete the session.
- **First admin:** Run `node scripts/seedAdmin.js` from `backend/` if needed for session tests.

## Code Structure
**How is the code organized?**

- New: `backend/services/PaymentService.js` — initiate (card/QR → SePay URL) and cash confirm (cash drawer).
- New: `backend/services/payments/SepayAdapter.js` (or equivalent) — thin wrapper around SePay’s client or REST API, handling URL/session creation and webhook verification based on env configuration.
- New: `backend/services/CashDrawerService.js` — validate cash_drawer_confirmed and optionally confirmed_by; no record-only cash.
- Webhook route `POST /api/payments/webhook` and checkout redirect script `GET /api/payments/sepay/checkout-submit.js` — call SepayAdapter (X-Secret-Key verification) (package’s verifyWebhook), find session, update bill paid; lives in paymentRoutes.js. Checkout uses external script; form-action allows SePay.
- SessionController: processPayment calls PaymentService (initiate or cash confirm); session is marked paid for cash in controller, for card/QR in webhook handler.

## Implementation Notes
**Key technical details to remember:**

### Core Features
- **Payment Service:** For **card/QR**: call SePay Adapter to build payment URL (initiate); return `{ payment_url }` to client; do **not** mark session paid here. For **cash**: call Cash Drawer Service; only if confirmation present (e.g. payment_data.cash_drawer_confirmed) return success and allow controller to set receipt and bill paid.
- **SePay Adapter:** Use SePay’s official SDK/client or a small REST client wrapper. Configure it from env (merchant id, key/secret, base URL, webhook secret). **Build URL:** create a hosted payment session with amount, session reference, client IP, return URL, and webhook URL; adapter returns a full payment URL string. **Webhook:** verify SePay’s callback (signature, status, amount) and map to our normalized shape (success, transaction_id, gateway_transaction_id, gateway_response). No custom crypto.
- **Cash Drawer Service:** Require payment_data.cash_drawer_confirmed (and optionally confirmed_by / drawer_session_id). Reject cash payment without it (400); no “record-only” cash.
- **Webhook handler:** POST endpoint for SePay webhook; use the adapter to verify and parse the callback; find session by the reference we stored in SePay; validate amount; update session (bill paid, receipt); respond 200; idempotent by SePay transaction id.
- **SessionController:** processPayment: card/QR → PaymentService.initiate → payment_url; cash → PaymentService.confirmCash → set receipt and bill paid. Idempotency_key for initiate; webhook idempotent by transaction id.

### Patterns & Best Practices
- Initiate vs confirm: session is only marked paid on (1) webhook success or (2) cash confirm. Never mark paid on initiate only.
- Webhook: always verify SePay’s signature/payload integrity before updating any state; respond 200 quickly so SePay does not retry unnecessarily; idempotent by gateway transaction id.
- Errors: initiate failure (e.g. SePay unreachable) → 502/503; invalid webhook → 400 and do not update session; cash without confirmation → 400.

## Integration Points
**How do pieces connect?**

- SessionController → PaymentService (initiate or confirmCash) → SePayAdapter (initiate) or CashDrawerService (cash).
- SePay gateway → POST our webhook URL → Webhook handler → SePayAdapter.verifyAndParse() (or equivalent) → SessionController or service to update session.
- Session model: bill.receipt extended with optional provider, gateway_transaction_id, confirmed_via (webhook | cash_drawer).

## Error Handling
**How do we handle failures?**

- Initiate (SePay URL build) failure: return 502/503; session stays unpaid; client can retry with idempotency_key.
- Webhook: invalid signature → 400, do not update session; amount mismatch → 400; duplicate transaction id → 200 (idempotent).
- Cash without cash_drawer_confirmed: 400 with clear message.
- Log errors without sensitive data; log request_id / transaction id for correlation.

## Performance Considerations
**How do we keep it fast?**

- Initiate: only build SePay URL or session (typically no blocking remote call on initiate); keep response &lt; 1s.
- Webhook: verify signature and update session; respond within a few seconds so SePay does not timeout; do not do heavy work synchronously in webhook.

## Security Notes
**What security measures are in place?**

- SePay secrets in env only. **Webhook verification** : X-Secret-Key verified with crypto.timingSafeEqual; configure SePay IPN auth’s type = SECRET_KEY in Payment Gateway → IPN, which performs signature/check; we do not implement custom crypto. Validate amount against session.bill.amount; HTTPS for webhook URL. **Checkout CSP:** External script for form auto-submit; Helmet form-action includes https://pay-sandbox.sepay.vn and https://pay.sepay.vn.

## Kiosk Integration
**How do kiosks use the payment API?**

- **Cash kiosk flow:**
  - `POST /api/sessions/:session_id/payment` with:
    - `method: "cash"`
    - `payment_data.cash_drawer_confirmed: true`
    - optional `payment_data.confirmed_by` and `payment_data.amount`
  - **Responses:**
    - `200` – session bill marked paid; receipt stored with `provider: "cash"`, `confirmed_via: "cash_drawer"`.
    - `400` – invalid method, missing or false `cash_drawer_confirmed`, or payment amount mismatch.
- **Card/QR kiosk flow (SePay):**
  - `POST /api/sessions/:session_id/payment` with:
    - `method: "qr"` (or another gateway method)
    - optional `payment_data.order_info`
  - **Responses:**
    - `200` – returns `{ payment_url, session_id, provider: "sepay" }`; session is still unpaid.
    - Client/kiosk opens `payment_url` in a browser; SePay redirects the user and later calls `POST /api/payments/webhook/sepay`.
  - Webhook marks the session paid when signature and amount are valid. Kiosk then calls `POST /api/sessions/:session_id/complete` or `POST /api/sessions/:session_id/exit` to finish exit.
- **Idempotency:**
  - `idempotency_key` on cash payments prevents double-processing for the same session.
  - Gateway idempotency is handled by SePay transaction id in the webhook; duplicate callbacks with the same transaction id are ignored after the first success.

### Who decides when to complete a paid session?

- The backend **never auto-completes** a session when payment succeeds; it only enforces:
  - `completeSession` / `exitFlow` require `session.bill.status === 'paid'` (or covered by membership) and `session.status !== 'complete'`.
- **Kiosk flow (guest/operator at gate):**
  - For SePay: kiosk initiates payment → user pays on SePay → webhook marks bill paid → kiosk (role `kiosk`) calls `POST /api/sessions/:session_id/exit` (or `/complete`) to finish exit and open the gate.
  - For cash: kiosk/operator triggers drawer cycle; when the device/UX confirms success and sends `cash_drawer_confirmed: true`, the backend marks the bill paid; kiosk/operator then calls `/exit` or `/complete` to close the session.
- **Operator vs kiosk attribution (optional):**
  - The caller determines the channel (e.g. `req.user.role === 'kiosk'` vs `'admin'`), and clients may pass `payment_data.source` (`"kiosk" | "operator" | "api"`) so receipts can record how the payment was performed.

## SePay Integration Reference (implementation)
**What does the adapter use from SePay?**

- Use SePay’s official SDK or REST API (per SePay’s documentation) rather than implementing raw signature logic ourselves.
- **Create payment / build URL:** Call SePay to create a payment or checkout session with amount, currency, reference (session id or order id), return URL, and webhook URL; adapter returns the hosted payment URL.
- **Verify webhook:** Use SePay’s documented mechanism (e.g. HMAC or signed headers) to verify authenticity and parse the payload; adapter maps this to our normalized receipt shape (success, transaction_id, gateway_transaction_id, gateway_response).
- **Optional browser return verification:** If SePay supports a return URL verification step, the adapter may expose a helper to validate that redirect as well.

## Deployment Notes
**What needs to be configured for deployment?**

- Set SePay env vars in `backend/.env` (see `.env.example`): `SEPAY_MERCHANT_ID`, `SEPAY_SECRET_KEY`, `SEPAY_ENV`, `BASE_URL`, optional `SEPAY_WEBHOOK_SECRET`. In SePay Payment Gateway → IPN: set auth type = SECRET_KEY (same value as SEPAY_SECRET_KEY).
- Expose a public HTTPS URL for `POST /api/payments/webhook` and configure it as the IPN URL in SePay Payment Gateway → Configuration → IPN. Set auth type = SECRET_KEY and use your SEPAY_SECRET_KEY.
- Ensure firewalls/load balancers allow SePay’s webhook IPs or domains to reach the webhook.
- For sandbox testing, use a tunneling tool (e.g. ngrok) to expose the webhook and point the SePay sandbox to that URL.
- The example browser return URL `http://localhost:3000/sepay/result` (and `SEPAY_RETURN_URL` pointing to it) is a **placeholder** for a real frontend page. In production, set `SEPAY_RETURN_URL` (or `BASE_URL` + `/sepay/result`) to your deployed frontend URL that will show payment success/error before the driver returns to the kiosk flow.
- Coordinate with kiosk clients so they:
  - Call `POST /api/sessions/:session_id/payment` (cash or gateway) with a valid token.
  - For SePay gateway, open `payment_url` and wait for webhook completion before finishing exit.
