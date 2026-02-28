---
phase: design
title: Design — Users, Membership, RFID & Card Inventory
description: Design for admin-only membership/RFID flows and membership card inventory (Option A).
---

# System Design — Users, Membership, and RFID

## Architecture Overview

**What is the high-level system structure?**

- Backend modules:
  - `UserController` and `users` routes for user CRUD and admin-only membership/RFID operations.
  - `rfidUniqueness` library for global RFID uniqueness checks.
  - `MembershipCard` model as the **membership card inventory**.
  - Existing `GuestCard` model for guest-only cards.

```mermaid
graph TD
  subgraph AdminUI[Admin / POS UI]
    A1[Grant membership<br/>scan membership card]
    A2[Assign / reassign RFID]
  end

  subgraph Backend[Backend API]
    R[Routes /users]
    UC[UserController.js]
    RU[rfidUniqueness.js]
  end

  subgraph DB[MongoDB]
    U[(User)]
    M[(Membership)]
    MC[(MembershipCard)]
    GC[(GuestCard)]
  end

  A1 -->|POST /users/:uid/grant-membership { plan, rfid? }| R --> UC
  A2 -->|POST /users/:uid/assign-rfid { rfid }| R --> UC

  UC -->|read/write| U
  UC -->|read| M
  UC -->|read/write| MC
  UC -->|uniqueness checks| RU

  RU -->|check against| U
  RU -->|check against| GC
```

## Data Models

**What data do we need to manage?**

- **User**
  - `user_id` (business identifier)
  - `membership_plan` (`status`, `plan`, `start_date`, `end_date`)
  - `rfid_cards[]` — membership/identity cards bound to the user.

- **Membership**
  - Plan metadata, referenced by `membership_plan.plan`.

- **GuestCard**
  - `card_id` — guest-only card IDs for temporary sessions.
  - Status/lifecycle independent of membership cards.

- **MembershipCard** (new)
  - `card_id` (string, unique, indexed).
  - `status`: `"available" | "assigned" | "disabled"`.
  - `assigned_user_id`: `User.user_id` when assigned.
  - `lot_id`, `batch_id`, `metadata`: optional, for operational grouping and traceability.

- Data flow:
  - Bulk operations populate `MembershipCard` with `status = "available"`.
  - At membership grant time, controllers:
    - Read from `MembershipCard` by `card_id`.
    - Update `status` and `assigned_user_id`.
    - Update `User.rfid_cards[]`.

## API Design

**How do components communicate?**

- **Admin-only endpoints** (mounted under `/users` with `authenticate` and `requireAdmin` where configured):

  - `POST /users`
    - Allowed fields: `profile`, `user_name`, `password`, `guest_type`.
    - Rejects bodies containing `membership_plan` or `rfid_cards`.

  - `PUT /users/:uid`
    - Same allowlist and rejection behavior as create.

  - `POST /users/:uid/grant-membership`
    - **Auth:** admin.
    - **Body:**
      - `plan` (required) — `Membership._id` or `membership_id`.
      - `start_date`, `end_date` (optional).
      - `rfid` (optional) — scanned membership card ID.
    - **Behavior:**
      1. Load user (`user_id = uid`) and membership plan.
      2. Set `user.membership_plan` to active with resolved plan and dates.
      3. If `rfid` is provided:
         - Look up `MembershipCard` by `card_id = rfid`.
         - Require `status = "available"`.
         - Call `checkRfidCardsUniqueness([rfid], { excludeUserId: uid })`.
         - Append `rfid` to `user.rfid_cards` if not already present.
         - Update membership card: `status = "assigned"`, `assigned_user_id = uid`.
      4. If `rfid` is not provided and the user has no existing RFIDs:
         - Auto-generate a synthetic RFID, ensure uniqueness via `checkRfidCardsUniqueness`, and add to `user.rfid_cards`.
      5. Save user.
    - **Response:** updated user with membership and RFID state.

  - `POST /users/:uid/assign-rfid`
    - **Auth:** admin.
    - **Body:** `rfid` (required).
    - **Behavior:** use `checkRfidCardsUniqueness` and append to `user.rfid_cards` if not present; no interaction with `MembershipCard` (suitable for manual or legacy flows).

- **Card inventory (future/adjacent APIs)**

  These APIs are not yet implemented in code but are part of the intended design for admin tools:

  - `POST /membership-cards/bulk`
    - **Auth:** admin.
    - **Body:** `{ cards: string[], lot_id?, batch_id?, metadata? }`.
    - **Behavior:** For each unique `card_id` in `cards`:
      - Ignore duplicates **within the request** (e.g. double scans).
      - Reject any card that already exists in `MembershipCard` or collides with `User.rfid_cards` / `GuestCard.card_id`.
      - Insert new `MembershipCard` rows with `status = "available"` and provided metadata.
    - **Usage from UI:** Admin card import tool scans multiple membership cards into a table/list, de-duplicates locally, then submits them once.

  - `POST /guest-cards/bulk` (or equivalent GuestCard admin API)
    - **Auth:** admin.
    - **Behavior:** Similar to membership bulk import but targeting the `GuestCard` collection.

## Component Breakdown

**What are the major building blocks?**

- **Backend services/modules**
  - `backend/controllers/UserController.js`
    - Owns user CRUD and admin-only membership/RFID flows.
  - `backend/lib/rfidUniqueness.js`
    - Centralizes checks for collisions between `User.rfid_cards` and `GuestCard.card_id`.
  - `backend/models/MembershipCard.js`
    - Defines the inventory of membership cards.

- **Database/storage layer**
  - MongoDB collections: `users`, `memberships`, `guestcards`, `membershipcards`.

## Design Decisions

**Why did we choose this approach?**

- **Separate membership card inventory (Option A)**:
  - Provides a clean way to pre-load and manage physical membership cards.
  - Makes it easy to see which cards are available vs. assigned vs. disabled.
  - Helps operations reason about bulk card batches and stock.

- **Admin-only control over membership and RFID**:
  - Prevents regular clients from elevating privileges by setting membership or RFID fields directly.
  - Keeps card assignment logic at a single, auditable API surface.

- **Global RFID uniqueness via shared lib**:
  - Avoids scattered ad hoc checks throughout the codebase.
  - Makes it straightforward to maintain invariants as new card-related features are added.

- **Fallback to synthetic RFIDs**:
  - Allows deployments without physical card inventories to still function.
  - Keeps existing behavior available while encouraging physical card workflows where appropriate.

## Non-Functional Requirements

**How should the system perform?**

- **Performance**
  - RFID uniqueness checks should scale to large batches:
    - `checkRfidCardsUniqueness` uses **set-based Mongo queries**, not per-RFID loops.
  - Membership grants and RFID assignments are expected to be low-volume compared to session traffic; per-request cost is acceptable.

- **Scalability**
  - Membership card inventory is a simple collection; can handle tens or hundreds of thousands of cards.
  - No cross-shard transactions or joins required.

- **Security**
  - Membership and RFID operations are admin-only.
  - card IDs are treated as opaque strings; no sensitive information is encoded in them.

- **Reliability**
  - If card inventory is unavailable or misconfigured, fallback to synthetic RFID ensures membership grant can still complete (where acceptable by ops policy).

