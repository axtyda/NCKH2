---

## phase: implementation
title: Users, Membership, and RFID
description: User API restrictions, grant-membership and assign-rfid (admin), RFID uniqueness, and auto-assign RFID on membership grant.

# Implementation: Users, Membership, and RFID

## Overview

User create/update no longer accept `membership_plan` or `rfid_cards` in the body (security: clients cannot self-assign membership or RFID). Membership and RFID are managed only via **admin-only** endpoints. RFID uniqueness is enforced across users and guest cards, and a **membership card inventory** (`MembershipCard`) is used to manage physical membership cards at scale. When an admin grants a membership to a user, they can either:

- Provide a scanned physical card (`rfid`) from the membership card inventory, which is then bound to that user, **or**
- Omit `rfid`, in which case the system auto-generates a synthetic RFID only when the user had no RFID before (fallback mode).

---

## Related files


| Layer          | File                                                                                                                        | Responsibility                                                                                                                                                                                                                                                                                                              |
| -------------- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Lib**        | `backend/lib/rfidUniqueness.js`                                                                                             | `checkRfidCardsUniqueness(rfidCards, { excludeUserId? })`, `checkGuestCardIdUniqueness(cardId)`. Ensures each RFID is unique across User.rfid_cards and GuestCard.card_id using set-based queries.                                                                                                                          |
| **Controller** | `backend/controllers/UserController.js`                                                                                     | Create/update use allowlists; reject body containing `membership_plan` or `rfid_cards`. `grantMembership`, `assignRfid` (admin-only). `grantMembership` can bind a **physical membership card** from the `MembershipCard` inventory when `rfid` is provided, or auto-assign a synthetic RFID when the user had none before. |
| **Routes**     | `backend/routes/users.js`                                                                                                   | `POST /users`, `GET/PUT/DELETE /users/:uid`; `POST /users/:uid/grant-membership`, `POST /users/:uid/assign-rfid` (with `requireAdmin`). Mounted at `/users` with `authenticate`.                                                                                                                                            |
| **Models**     | `backend/models/User.js`, `backend/models/Membership.js`, `backend/models/GuestCard.js`, `backend/models/MembershipCard.js` | User: profile, user_name, password, guest_type (writable via API); membership_plan, rfid_cards (writable only via grant-membership / assign-rfid). `MembershipCard`: inventory of physical membership cards with status (available/assigned/disabled).                                                                      |


---

## User create and update (allowlist)

- **POST /users** (create): Allowed body fields are **allowlisted**: `profile`, `user_name`, `password`, `guest_type`. If the client sends `membership_plan` or `rfid_cards`, the API returns **400** with a message directing use of the admin endpoints.
- **PUT /users/:uid** (update): Same restriction; allowed fields: `profile`, `user_name`, `password`, `guest_type`. Sending `membership_plan` or `rfid_cards` returns **400**.

So "how do we give membership to a user?" and "how do we assign RFID?" are answered by the admin-only endpoints below, not by the general user API.

---

## Admin-only endpoints

### POST /users/:uid/grant-membership

- **Auth:** `requireAdmin` (and `authenticate` on `/users`).
- **Body:** 
  - `plan` (required; Membership `_id` or `membership_id`),
  - optional `start_date`, `end_date`,
  - optional `rfid` — scanned physical membership card ID.
- **Behaviour:** 
  - Load user and membership plan; set `user.membership_plan` to `{ status: 'yes', plan: membership._id, start_date, end_date }`.
  - If `rfid` is provided:
    - Look up `MembershipCard` by `card_id = rfid`.
    - Require `status = "available"`; otherwise return 400.
    - Call `checkRfidCardsUniqueness([rfid], { excludeUserId: uid })` to ensure the card is not used by any other user or guest card.
    - Append `rfid` to `user.rfid_cards` (if not already present).
    - Update `MembershipCard` to `status = "assigned"` and `assigned_user_id = uid`.
  - If `rfid` is not provided and the user **had no RFID card before** (empty or missing `rfid_cards`), the controller **auto-generates** a unique RFID (format `RFID-<user_id>-<timestamp>-<random>`), checks uniqueness via `checkRfidCardsUniqueness` (excluding this user), pushes it to `user.rfid_cards`, then saves.
  - If the user already had at least one RFID and no `rfid` is provided, no auto-assign is performed.
- **Response:** Updated user (including `membership_plan` and any newly assigned `rfid_cards`).

### POST /users/:uid/assign-rfid

- **Auth:** `requireAdmin`.
- **Body:** `rfid` (required; string).
- **Behaviour:** Load user; run `checkRfidCardsUniqueness([rfid], { excludeUserId: uid })`; if ok, append `rfid` to `user.rfid_cards` (idempotent if already present); save.
- **Use cases:** Initial card issuance (if not relying on auto-assign), and **reassign** (e.g. lost card): call with a new RFID; the user then has the new card in `rfid_cards`. Old cards remain in the array unless a future "remove RFID" endpoint is added.

Manual assign and reassign are unchanged; they are the only way to set a **specific** RFID (e.g. physical card id). Auto-assign on grant-membership only runs when the user had zero RFIDs.

---

## RFID uniqueness

- **lib/rfidUniqueness.js:**  
  - `checkRfidCardsUniqueness(rfidCards, { excludeUserId? })`: Using set-based Mongo queries, ensure no **other** user has any of the RFIDs in `rfid_cards` and no **GuestCard** has them as `card_id`. Used on assign-rfid and grant-membership (both physical card and auto-assign paths).  
  - `checkGuestCardIdUniqueness(cardId)`: Ensure no user has that id in `rfid_cards` (for future GuestCard create/update if needed).
- **UserController** (create/update): Rejects requests that include `membership_plan` or `rfid_cards` with 400 and a message pointing to grant-membership and assign-rfid.
- **UserController** (assignRfid, grantMembership): Always call `checkRfidCardsUniqueness` before adding an RFID to a user, regardless of whether it came from the membership card inventory or was auto-generated.

---

## Calculate-bill precedence (session)

When **POST /api/sessions/:session_id/calculate-bill** receives both `amount` and `rate_per_hour`, the source used is controlled by env `**BILL_PREFER_FIXED_WHEN_BOTH`** (see `backend/.env.example` and `SessionService.computeGuestBill`):

- `**true**` (default): Use fixed `amount` (`amount_source: 'fixed'`).
- `**false**`: Use `rate_per_hour` (hourly or rate_card).

Documented in [Knowledge: Session](knowledge-session.md) and [Knowledge: Session Controller](knowledge-session-controller.md).

---

## Postman and env

- **backend/postman/README.md:** Sections "Users: membership and RFID (admin only)" and "Calculate-bill: amount vs rate_per_hour" describe the API and config.
- **backend/postman/Parking-Lot-API:** "Create user" uses only allowlisted fields; "Grant membership (admin)" and "Assign RFID (admin)" call the new endpoints. Env **Parking-Lot-Local** provides `authToken` (use admin token for grant/assign).
- **backend/.env.example:** `BILL_PREFER_FIXED_WHEN_BOTH` documented.

---

## Card import & reader workflows

This section describes how **physical RFID readers** and **card import tools** interact with the backend APIs.

### 1. Card type is defined at import time

- **Membership cards** are created as `MembershipCard` documents (e.g. via a future `POST /membership-cards` or bulk import endpoint):
  - `card_id` = scanned/entered physical ID
  - `status = "available"` when first imported
- **Guest cards** are created as `GuestCard` documents via their own admin/import path.
- The backend treats:
  - Any card in `MembershipCard` as a **membership card**.
  - Any card in `GuestCard` as a **guest card**.
  - Cards not present in either collection as **unknown**.

### 2. Physical reader usage modes

The same Serial/USB RFID reader can be used in multiple contexts:

- **Entry/exit runtime**:
  - Reader feeds scans into kiosk/entry software, which then calls runtime session APIs (e.g. `/api/sessions/entry`) or publishes via MQTT.
- **Admin import tool**:
  - Entry/exit software pauses listening.
  - An admin UI (web or desktop) listens for scans and:
    - Uses a **type toggle** (`membership` vs `guest`) to decide which backend API to call.
    - On each scan, collects card IDs in a list.
    - On confirmation, calls:
      - `POST /membership-cards` or `/membership-cards/bulk` for membership cards, or
      - GuestCard admin API for guest cards.

From the backend’s perspective, a “scan” is always just the **string** used as `card_id` or `rfid` in these APIs.

### 3. Safety when operator scans the wrong card

- When granting membership with a scanned card (`POST /users/:uid/grant-membership` with `rfid`):
  - Backend looks up `MembershipCard(card_id = rfid)`.
  - If not found → 400 `"Unknown membership card RFID"` (e.g. guest or unknown card).
  - If found but `status !== "available"` → 400 `"Membership card is not available"` (already assigned/disabled).
  - If uniqueness checks fail (RFID already in `User.rfid_cards` or `GuestCard.card_id`) → 400 with a clear collision message.
- This ensures that:
  - A **guest card** cannot accidentally be bound as a membership card.
  - A **used membership card** cannot be reassigned silently; admin must resolve the conflict explicitly.

