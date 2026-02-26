# Postman Collections

## Collections

| Collection | Purpose |
|------------|--------|
| **Session Controller – Entry→Exit Flows** | Guest flow (entry → attach-plate → calculate-bill → **payment** → complete) and member exit. Payment step uses `cash_drawer_confirmed: true` or, for gateway, assumes bill is already marked paid by SePay webhook. |
| **Session Payment – Integration** | Payment API integration: cash success/reject and session receipt verification; SePay gateway initiate requests return a `payment_url` for sandbox testing, and the webhook marks the bill paid. |
| **Session Controller – Manual tests** | Additional manual test cases. |
| **Parking-Lot-API** | General API reference. |

## Payment integration (Postman)

**Collection:** `session-payment-integration.postman_collection.json`

### Variables (collection or environment)

- **baseUrl** – e.g. `http://localhost:3000`
- **authToken** – Valid JWT (kiosk or admin)
- **guestSessionId** – Session that has an **unpaid bill** (create via guest entry + attach-plate + calculate-bill, or use **Session Controller – Entry→Exit Flows** steps 1–3 first)

### Run order

1. **1. Initiate payment (gateway)** or **1b. Initiate payment (card – avoid QR)** – Expect 200, `payment_url`. Open the URL in a browser to reach SePay sandbox and complete payment. Session stays unpaid until the SePay webhook is received.
2. **2. Cash payment (success)** – Use a session with unpaid bill. Expect 200, `bill.status=paid`, receipt with `provider: cash`, `confirmed_via: cash_drawer`.
3. **3. Cash payment (reject)** – Use another unpaid session (or skip step 2). Expect 400, message about `cash_drawer_confirmed`.
4. **4. Get session** – Verify `bill.status` and `receipt` after payment.

### Full guest + payment flow (two collections)

1. **Entry→Exit Flows:** Run **GUEST FLOW – 1, 2, 3** (entry, attach-plate, calculate-bill). Note `guestSessionId` (or let the script set it).
2. **Payment Integration:** Set `guestSessionId`. Run **1. Initiate (QR)** to get a SePay `payment_url`, open it, and use “Giả lập thanh toán” (or equivalent) in SePay sandbox so the webhook marks the bill paid. Optionally run **2. Cash (success)** or **3. Cash (reject)** for cash flows.
3. **Entry→Exit Flows:** Run the atomic exit/complete step for the same `guestSessionId` to finish the session once `bill.status === 'paid'`.

### Notes

- For SePay, do not call the webhook endpoint manually from Postman; it is invoked by SePay sandbox when you complete payment via the `payment_url`.
