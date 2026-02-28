---
phase: requirements
title: Users, Membership, RFID & Card Inventory
description: Requirements for managing users, memberships, and large inventories of physical RFID cards (guest and membership).
---

# Requirements — Users, Membership, and RFID

## Problem Statement

**What problem are we solving?**

- The system must manage **large numbers of RFID cards** for both:
  - **Guest cards** (short-lived parking sessions, not tied to a specific person).
  - **Membership cards** (long-lived, assigned to a specific user with a membership plan).
- Previously, users could be given membership and RFID cards in an ad-hoc way, including:
  - Directly setting membership or RFID fields on user create/update (too much power for non-admin clients).
  - Auto-generating synthetic RFID values that do not correspond to real physical cards.
- Operations need a **clean, auditable flow** where:
  - All **physical cards** are pre-loaded into the system.
  - Each card is clearly **available / assigned / disabled**.
  - A card can belong to **exactly one owner context**:
    - Either a `GuestCard` in the guest pool, or
    - A member card assigned to a `User`.

## Goals & Objectives

**What do we want to achieve?**

- **Primary goals**
  - Enforce that **clients cannot self-assign membership or RFID** via general user APIs.
  - Provide **admin-only** workflows for:
    - Granting membership to a user.
    - Assigning or reassigning RFID cards to members.
  - Support a **membership card inventory pool** so operations can:
    - Bulk-import physical membership cards.
    - Scan a card at the time of sale and reliably assign it to a user.
  - Guarantee that each RFID value is **globally unique** across:
    - `User.rfid_cards[]` and
    - `GuestCard.card_id` (and membership card inventory, at assignment time).

- **Secondary goals**
  - Keep existing guest card flows intact (guest cards remain separate from member cards).
  - Allow fallback to auto-generated RFIDs only when a physical inventory is not in use.
  - Provide clear error messages for RFID collisions and invalid states (e.g. card already assigned).

- **Non-goals**
  - Building a full UI for card batch import/export (handled by ops tools or separate scripts).
  - Supporting multiple membership cards per user beyond what `rfid_cards[]` already allows.
  - Implementing card lifecycle analytics or reporting beyond simple status tracking.

## User Stories & Use Cases

**How will users interact with the solution?**

- **Admin / Operator**
  - As an admin, I want to **grant a membership** to a user using a **scanned physical card**, so that the card is uniquely bound to that user and tracked in inventory.
  - As an admin, I want to **reassign** a membership card (e.g. lost card, new card) while ensuring the new card is not used anywhere else.
  - As an operator, I want to be **blocked** from accidentally assigning a card that is already assigned or registered as a guest card.

- **System / Integration**
  - As a backend service, I must ensure that any RFID used as a user card is **not also** registered as a `GuestCard`.
  - As a backend service, I must be able to handle **large batches of card IDs** without per-card queries, to keep import and validation performant.

- **Operational flows**
  - **Single-card membership sale**:
    - Operator opens an admin "Grant membership" tool, focuses the RFID field, taps a physical membership card on the reader.
    - UI sends the scanned `rfid` + membership `plan` to backend, which validates that the card exists in `MembershipCard` with `status = "available"`, passes uniqueness checks, and then assigns it to the user.
  - **Bulk membership card import**:
    - Operator opens a "Card import" tool, selects **card type** (membership vs guest) via a toggle.
    - Scans multiple cards in sequence; the tool displays them in a table/list, automatically removing duplicates from double scans.
    - On "Save", the tool sends all unique card IDs to a bulk API (e.g. `POST /membership-cards/bulk`), which marks them as `available` in the inventory and fails fast on collisions (already used by users or guest cards).
  - **Guest card import**:
    - Similar flow as membership card import, but storing scanned IDs in the `GuestCard` collection via its own admin/bulk API.
  - If no card is scanned (e.g. demo environment), backend may fall back to auto-generating a unique, synthetic RFID for the user.

## Success Criteria

**How will we know when we're done?**

- No public user create/update endpoint accepts `membership_plan` or `rfid_cards`.
- All membership grants go through an **admin-only** endpoint.
- When giving membership to a user:
  - If an RFID is provided, it must be:
    - Present in the membership card inventory.
    - In `status = "available"`.
    - Not present in any `User.rfid_cards` or `GuestCard.card_id`.
  - If no RFID is provided and the user has no card yet, a **unique** synthetic RFID is auto-assigned.
- Any attempt to assign an RFID that violates uniqueness rules returns a clear 4xx error.
- Performance: checking RFID uniqueness for a list of cards uses **set-based queries** rather than one query per card.

## Constraints & Assumptions

**What limitations do we need to work within?**

- Technical constraints
  - MongoDB is the backing store; we use Mongoose models for `User`, `Membership`, `GuestCard`, and new `MembershipCard`.
  - Existing guest card flows must remain backward compatible.

- Business constraints
  - Some deployments may **not** use pre-printed membership cards initially, so auto-generated RFIDs must remain supported as a fallback.
  - Operations may pre-load card inventories via offline scripts (not necessarily via API).

- Assumptions
  - `User.user_id` is the stable business identifier for users (not Mongo `_id`), and will be stored in membership card assignments.
  - Card IDs read from physical cards can be modeled as opaque strings.

## Questions & Open Items

**What do we still need to clarify?**

- Whether a single membership card may later be **unassigned** from a user and returned to the available pool (future enhancement).
- Whether a user may hold **multiple active membership cards**, or if operations want to restrict to one per user at the business level.
- Whether we need dedicated APIs for **bulk card import** vs. relying on one-off scripts.

