---
phase: testing
title: Testing — Users, Membership, RFID & Card Inventory
description: Testing strategy for admin-only membership/RFID flows and membership card inventory.
---

# Testing Strategy — Users, Membership, RFID & Card Inventory

## Test Coverage Goals

**What level of testing do we aim for?**

- 100% unit test coverage on:
  - `rfidUniqueness` helper functions.
  - `grantMembership` and `assignRfid` behavior around RFID uniqueness and error paths.
  - `MembershipCard`-related logic inside `grantMembership`.
- Integration tests for:
  - `POST /users/:uid/grant-membership`.
  - `POST /users/:uid/assign-rfid`.
  - Interactions with `GuestCard` when RFIDs may collide.

## Unit Tests

**What individual components need testing?**

### `rfidUniqueness.js`

- [ ] Test case 1: Returns `{ ok: true }` when given an empty list of RFIDs.
- [ ] Test case 2: Returns `{ ok: true }` when RFIDs are unique and unused across users and guest cards.
- [ ] Test case 3: Returns `{ ok: false }` with a clear message when an RFID is already in `User.rfid_cards`.
- [ ] Test case 4: Returns `{ ok: false }` when an RFID is already present as `GuestCard.card_id`.
- [ ] Test case 5: Honors `excludeUserId`, allowing a user to re-save their own RFID set without collision.

### `UserController.grantMembership`

- [ ] Test case 1: Grants membership and auto-generates RFID when user has no RFID and no `rfid` is provided.
- [ ] Test case 2: Grants membership using a **physical card**:
  - `MembershipCard` exists with `status = "available"`, `rfid` provided.
  - Card becomes `status = "assigned"`, `assigned_user_id = uid`.
  - `rfid` is added to `user.rfid_cards`.
- [ ] Test case 3: Fails with 400 when `rfid` is provided but no `MembershipCard` exists.
- [ ] Test case 4: Fails with 400 when `rfid` is provided but `MembershipCard.status !== "available"`.
- [ ] Test case 5: Fails with 400 when `rfid` is already in use by another user or guest card (via `checkRfidCardsUniqueness`).
- [ ] Test case 6: Does **not** auto-generate a new RFID when user already has one and no `rfid` is provided.

### `UserController.assignRfid`

- [ ] Test case 1: Assigns a new RFID when it is unique and not in `GuestCard`.
- [ ] Test case 2: Idempotently returns success when RFID already exists on `user.rfid_cards`.
- [ ] Test case 3: Returns 400 when RFID collides with another user or a guest card.

## Integration Tests

**How do we test component interactions?**

- [ ] Scenario 1: Full flow of `POST /users/:uid/grant-membership` with scanned card:
  - Pre-create `User`, `Membership`, and `MembershipCard` (`status = "available"`).
  - Call endpoint with `{ plan, rfid }`.
  - Assert user has membership, card is assigned, and no collisions occur.
- [ ] Scenario 2: Guest card and membership card collision prevention:
  - Create a `GuestCard` with `card_id = X`.
  - Attempt to assign `rfid = X` via `grantMembership` or `assignRfid`.
  - Expect 400 with clear error indicating collision.
- [ ] Scenario 3: Auto-generated RFID path:
  - User with no RFID, `grantMembership` called without `rfid`.
  - Ensure a new RFID is added and is unique across all collections.

## End-to-End Tests

**What user flows need validation?**

- [ ] Flow 1: Admin sells membership with a physical card:
  - Scan card → UI calls `grant-membership` with `plan + rfid`.
  - User logs in / interacts with system and uses that RFID successfully (integration with session flows can be tested separately).
- [ ] Flow 2: Admin reassigns a new card to a member whose card was lost:
  - Old card remains recorded but operational flows use the new card.

## Test Data

**What data do we use for testing?**

- Minimal seed data:
  - 2–3 test users.
  - 1–2 membership plans.
  - Several `GuestCard` and `MembershipCard` entries to cover free/assigned/disabled states.

## Manual Testing

**What requires human validation?**

- Admin UX flows in Postman or the admin UI:
  - Successful membership grant with physical card.
  - Clear error behavior when attempting to reuse cards or use unknown card IDs.

