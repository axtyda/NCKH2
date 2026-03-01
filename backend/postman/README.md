# Postman Collections

For full implementation details (session entry, users/membership/RFID, calculate-bill), see **`docs/ai/implementation/`** (e.g. `knowledge-session.md`, `knowledge-session-controller.md`, `feature-users-membership-rfid.md`).

## Overview

Use the **Parking-Lot-Local** environment for all collections. It provides `base_url`, `baseUrl`, and every variable needed for Session & Payment tests (tokens, IDs, test data). Optional variables can stay empty and are set by the **Parking-Lot-API** run or by **Session & Payment Tests** (e.g. `guestSessionId`, `memberSessionId`).

## Collections

| Collection | Purpose |
|------------|--------|
| **Parking Lot Management API** (`Parking-Lot-API.postman_collection.json`) | Full API: Health, Lots, Zones, Slots, Occupancy, Devices (incl. Pair, Delete), Kiosks (incl. Get by ID, Update, Delete), Guidance, Layout Templates, Memberships (incl. Delete), Non-Memberships (incl. Update, Delete), Users (incl. Delete), Admins (incl. Update, Delete), **Config** (GET/PATCH), Sessions (incl. Estimate bill, Update, Update plate), System Log (incl. Update, Delete), Cleanup. **Login admin** populates `authToken` and `adminToken`. |
| **Session & Payment Tests** (`Session-And-Payment-Tests.postman_collection.json`) | Single collection for all session and payment tests: **Guest Flow**, **Member Flow**, **Payment Integration**, **Manual & RBAC & Lookup**. Every request has test scripts; use Collection Runner for automation. |

## Recommended run order

1. **Environment**  
   Select **Parking-Lot-Local**. Set `lotId` if you have seed data (e.g. `LOT-1` from `node scripts/seedDemoData.js`); otherwise run step 2 first. `gate_id` defaults to `Gate 1`.

2. **Parking-Lot-API** (recommended before session tests)  
   Run Login admin first to populate authToken/adminToken, then the folders you need (e.g. Health → Lots → Zones → … → Users → Admins → Config → Sessions “Create session”). This populates `lot_id`, `lotId`, `zone_id`, `slot_id`, `device_id`, `kiosk_id`, `user_id`, `membership_plan_id`, `session_id`, `admin_id`, etc.

3. **Session & Payment Tests**  
   - **Guest Flow** – Run in order: 1. Guest entry → 2. Attach plate → 3. Calculate exit bill → 4. Process payment → 5. Complete session. Step 1 sets `guestSessionId` in the environment.  
   - **Member Flow** – Run in order: 1. Member entry → 2. Attach plate (optional) → 3. Exit. Step 1 sets `memberSessionId`.  
   - **Payment Integration** – Use when testing payment only: requires `guestSessionId` (e.g. from Guest Flow 1–3). Steps: Initiate (gateway or alternate), Cash success, Cash reject, Webhook (debug), Get session.  
   - **Manual & RBAC & Lookup** – Run as needed. Includes Estimate bill, Update plate, Lookup by plate/RFID, Exit override (RBAC), Stale unpaid. Set `exitOverrideSessionId`, `testPlate`, `testGuestRfid`, `testMemberRfid`, `testFreshCardRfid`, `lotId` in the environment when required.

## Environment variables (Parking-Lot-Local)

| Variable | Description |
|----------|-------------|
| `base_url`, `baseUrl` | API base URL (e.g. `http://localhost:3000`) |
| `authToken`, `adminToken`, `userToken` | JWT for auth (set manually or from login) |
| `lot_id`, `lotId` | Lot ID (set by Parking-Lot-API or manually; use `LOT-1` for seed demo) |
| `gate_id` | Gate name for session entry (default `Gate 1`; must exist in lot zones) |
| `zone_id`, `slot_id`, `device_id`, `kiosk_id` | Set by Parking-Lot-API or manually (see Device pairing below) |
| `session_id`, `guestSessionId`, `memberSessionId`, `exitOverrideSessionId` | Set by Session & Payment Tests or manually |
| `user_id`, `membership_id`, `membership_plan_id`, `non_membership_id`, `admin_id`, `log_id` | Set by Parking-Lot-API |
| `guestRfid`, `guestUserId`, `guestPlate`, `guestRatePerHour` | Guest flow (defaults provided) |
| `memberRfid`, `memberPlate` | Member flow (defaults provided) |
| `testPlate`, `testGuestRfid`, `testFreshCardRfid`, `testMemberRfid`, `lotId` | Lookup / manual tests |
| `staleUnpaidThreshold` | Minutes for stale-unpaid (default `30`) |
| `paymentUrl`, `webhookAmountVnd` | Payment integration (optional) |

## Device pairing (Postman)

**POST /api/devices/:device_id/pair** pairs a physical IoT device to a target (slot, zone, gate). In production, `device_id` comes from scanning the device (barcode, QR, or firmware ID). **In Postman, you simulate scanning by manually setting `device_id`** to any string (e.g. `my-sensor-001`, `detector-iot-1`).

- **No create-first needed**: The pair endpoint **upserts**—if the device does not exist, it is created; if it exists, its target is updated.
- **Environment**: Set `device_id` in Parking-Lot-Local to your chosen value, or edit the URL directly (e.g. `{{base_url}}/api/devices/my-sensor-001/pair`).
- **Body**: `{ "kind": "slot", "lot_id": "{{lot_id}}", "zone_id": "{{zone_id}}", "slot_id": "{{slot_id}}" }` (ensure lot, zone, slot exist from seed or prior API calls).

See `docs/ai/implementation/knowledge-iot-devices-mqtt.md` for full device model and pairing semantics.

## Config API (admin-only)

- **GET /api/config** – Effective runtime config with sensitive keys masked. Includes per-key effect metadata (immediate, restart_required, auth_reconfirm_required).
- **PATCH /api/config** – Update any config key (e.g. `rate_per_hour`, `session_completion_mode`). Response includes `requires_restart` and `requires_auth_reconfirm` when applicable.

## Session entry (one reader at the booth)

Use **POST /api/sessions/entry** with body `{ "RFID": "<card>", "lot_id": "<id>", "gate_id": "<gate>" }` (required `gate_id`; optional `device_id`). Requires admin or kiosk role. The server resolves from RFID only:

- **Guest card** (in GuestCard table) → guest session (unpaid bill).
- **Member card** (in User.rfid_cards with active membership) → member session (membership-covered).

No `user_id` or `entry_mode` in the body. The booth sends the same request for every scan.

- **POST /api/sessions/guest-entry** – Same body (RFID + lot_id + gate_id). Use when you know the card is a guest card; `user_id` is optional (if omitted, guest user is resolved from RFID).
- **POST /api/sessions** – For explicit member session with optional `user_id` and `entry_mode`.

## Payment integration (Session & Payment Tests)

- **Collection folder:** Session & Payment Tests → Payment Integration.
- **Prerequisite:** A session with an **unpaid bill** (e.g. run Guest Flow 1–3, or create session + attach-plate + calculate-bill via API).
- **Variables:** `baseUrl`, `authToken`, `guestSessionId` (from environment).
- **Flow:**  
  1. Initiate payment (gateway) or 1b (alternate) → expect 200 and `payment_url`. Open the URL in a browser to complete payment in SePay sandbox; the webhook marks the bill paid.  
  2. Cash payment (success) – use a session with unpaid bill; expect 200, `bill.status=paid`, receipt `provider: cash`, `confirmed_via: cash_drawer`.  
  3. Cash payment (reject) – expect 400 when `cash_drawer_confirmed` is missing.  
  4. Gateway webhook – manual debug only; expect 400/404/501/503 with empty payload.  
  5. Get session – verify `bill.status` and receipt after payment.

Do not call the payment webhook from Postman in normal flows; it is invoked by the SePay sandbox when you complete payment via `payment_url`.

## Users: membership and RFID (admin only)

**POST /users** and **PUT /users/:uid** no longer accept `membership_plan` or `rfid_cards`. Those fields are managed only by admin endpoints:

- **POST /users/:uid/grant-membership** (admin) – Body: `{ "plan": "<Membership _id or membership_id>", "start_date?", "end_date?" }`. Use after a membership purchase to activate a plan for the user.
- **POST /users/:uid/assign-rfid** (admin) – Body: `{ "rfid": "<card id>" }`. Assigns an RFID card to the user (uniqueness enforced). Use after card issuance.

So the flow is: create user (profile, user_name, password, guest_type) → admin grants membership → admin assigns RFID.

## Calculate-bill: amount vs rate_per_hour

**POST /api/sessions/:session_id/calculate-bill** accepts both `amount` (fixed) and `rate_per_hour`. Precedence is controlled by env **BILL_PREFER_FIXED_WHEN_BOTH** (default `true`):

- **true** – When both are sent, use fixed `amount` (`amount_source: "fixed"`).
- **false** – When both are sent, use `rate_per_hour` (hourly or rate_card).

So with default config, sending `{ "amount": 15000, "rate_per_hour": 10000 }` yields a fixed 15000 VND bill. The rule is documented in `SessionService.computeGuestBill`.
