---
phase: implementation
title: Implementation Guide
description: Technical implementation notes, patterns, and code guidelines
---

# Implementation Guide — Mobile Membership

## Development Setup
**How do we get started?**

- Ensure backend membership-related APIs are available:
  - `GET /users/:uid` (including `membership_plan`).
  - `GET /api/memberships` and `GET /api/memberships/:id`.
- Implement and expose the new `POST /api/memberships/:id/purchase` endpoint.
- Prepare test users with various membership states and sample membership plans.

## Code Structure
**How is the code organized?**

- Backend:
  - Extend `MembershipController` or add a dedicated controller function for `purchase`.
  - Route in `membershipRoutes.js` for `POST /api/memberships/:id/purchase`.
  - Reuse existing `grant-membership` logic from `UserController` where possible.
- Mobile:
  - `src/api/memberships.ts` — membership-related API calls.
  - `src/screens/membership/MembershipOverviewScreen.tsx`.
  - `src/screens/membership/MembershipPlansScreen.tsx`.
  - `src/screens/membership/MembershipPurchaseScreen.tsx` (or equivalent flow).

## Implementation Notes
**Key technical details to remember:**

- **Backend purchase flow**
  - Identify the requesting user from JWT (`req.user.id` → `user_id`).
  - Load the chosen membership plan.
  - Call into shared logic (similar to `grantMembership`) to update the user’s `membership_plan`.
  - Compute `start_date`/`end_date` from the plan’s configured `duration` when not explicitly provided so membership always has a clear validity window.
  - Decide whether to auto-assign RFID or leave that to separate admin or kiosk processes, keeping behavior consistent with existing rules.
  - In v1, assume that any required payment verification has already occurred upstream before hitting the purchase endpoint; the endpoint itself does not talk to a payment gateway.

- **Mobile membership overview**
  - Fetch `GET /users/:uid` after login to show current membership section.
  - Show status (`active`/`none`/`expired`) based on `membership_plan` and dates.

- **Mobile plans listing and purchase**
  - Fetch `GET /api/memberships` for list of plans.
  - On selecting a plan, show plan details and confirmation (including any informational text about payment).
  - Call `POST /api/memberships/:id/purchase` and update local user state on success.

## Integration Points
**How do pieces connect?**

- Membership status shown in the app should match what operator/admin tools see for the same `User`.
- Future features (e.g. using membership in session billing for mobile-driven flows) can rely on the same membership data produced here.
 - The History feature (`feature-mobile-history-receipts`) is intentionally gated to accounts that (a) have purchased at least one membership and (b) have an associated private RFID card, matching the requirement that history is only for authenticated members with their own card.

## Error Handling
**How do we handle failures?**

- Backend:
  - Return 400/404 for invalid plan IDs or nonexistent users.
  - Return 403 when a user tries to act on another user’s membership.
- Mobile:
  - Show clear error messages when membership plan load or purchase fails.
  - Provide retry options and avoid leaving the UI in an inconsistent state.

## Performance Considerations
**How do we keep it fast?**

- Membership reads and plan listing are low-volume; ensure appropriate indexes on identifiers used in lookups.
- Avoid heavy joins; rely on existing relationships between `User` and `Membership`.

## Security Notes
**What security measures are in place?**

- Use JWT auth to ensure users can only modify their own membership state.
- Keep admin-only operations (e.g. bulk membership updates, manual overrides) behind existing RBAC checks.
- Validate all incoming data to the purchase endpoint to prevent misuse.

