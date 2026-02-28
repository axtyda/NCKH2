---
phase: planning
title: Planning — Users, Membership, RFID & Card Inventory
description: Task breakdown for securing membership/RFID flows and introducing membership card inventory.
---

# Project Planning — Users, Membership, RFID & Card Inventory

## Milestones

**What are the major checkpoints?**

- [x] Milestone 1: Lock down user APIs so membership and RFID cannot be set directly.
- [x] Milestone 2: Introduce RFID uniqueness helper and enforce across users/guest cards.
- [x] Milestone 3: Add membership card inventory model and wire it into membership grant flow.
- [ ] Milestone 4: Add bulk import/export utilities and docs for membership cards (optional).
- [ ] Milestone 5: Extend Postman collection and docs to cover membership card inventory flows.

## Task Breakdown

**What specific work needs to be done?**

### Phase 1: Foundation

- [x] Task 1.1: Create feature requirements doc for users/membership/RFID.
- [x] Task 1.2: Define design for admin-only membership/RFID flows and membership card inventory (Option A).

### Phase 2: Core Features

- [x] Task 2.1: Implement allowlist-based create/update for users and reject direct membership/RFID changes.
- [x] Task 2.2: Implement `rfidUniqueness` library and integrate into user and guest card flows.
- [x] Task 2.3: Implement `MembershipCard` model to represent membership card inventory.
- [x] Task 2.4: Update `grantMembership` to accept an optional `rfid`, bind it via `MembershipCard` when provided, and fall back to synthetic RFID only when no card is supplied and user has no RFID.
- [ ] Task 2.5: Add admin-facing APIs or scripts for **single-card membership card creation** (simple `POST /membership-cards` path).
- [ ] Task 2.6: Add `POST /membership-cards/bulk` to support scanning multiple membership cards into a table/list, client-side de-duplication, and server-side collision detection.
- [ ] Task 2.7: Add guest card bulk admin API (e.g. `POST /guest-cards/bulk`) aligned with membership bulk import semantics.

### Phase 3: Integration & Polish

- [ ] Task 3.1: Update Postman collections to include membership card inventory examples and new `grant-membership` body with `rfid`.
- [ ] Task 3.2: Update operational docs to describe:
  - Single-card membership sale flows (scan once → save).
  - Bulk card import flows (scan many → table/list with duplicate detection → save).
  - Failure scenarios when scanning guest cards or already-assigned membership cards.

## Dependencies

**What needs to happen in what order?**

- `rfidUniqueness` must exist before wiring uniqueness checks into controllers.
- `MembershipCard` model must exist before `grantMembership` can use it to bind physical cards.
- Bulk import tooling depends on the `MembershipCard` schema being stable.

## Timeline & Estimates

**When will things be done?**  
(To be filled by the team based on sprint planning.)

## Risks & Mitigation

**What could go wrong?**

- Risk: Misconfigured card inventory (missing cards, wrong status) leads to failed membership grants.
  - Mitigation: Clear error messages on `grantMembership` and operational docs on how to fix inventory.
- Risk: Duplicate RFIDs imported via bulk tools.
  - Mitigation: Reuse `rfidUniqueness` checks during import; fail fast with detailed collisions.

## Resources Needed

**What do we need to succeed?**

- Admin/Postman environments updated with examples for membership cards.
- Ops guidelines for preparing and importing card lists.

