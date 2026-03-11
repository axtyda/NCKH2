---
phase: design
title: System Design & Architecture
description: Define the technical architecture, components, and data models
---

# System Design & Architecture — Mobile Membership

## Architecture Overview
**What is the high-level system structure?**

  - React Native mobile client uses authenticated requests (user JWT) to:
  - Read the current user’s membership status from the `User` resource.
  - Read available membership plans from membership APIs.
  - Initiate membership purchase/upgrade through a dedicated endpoint that leverages existing membership logic. In v1, this endpoint assumes payment has already been verified by an upstream flow and is responsible only for updating membership state, not interacting with a payment gateway directly.

```mermaid
graph TD
  MobileApp["React Native App"] -->|HTTPS + JWT| UserAPI["/users/:uid"]
  MobileApp --> PlansAPI["/api/memberships"]
  MobileApp --> PurchaseAPI["/api/memberships/:id/purchase (new)"]
  PurchaseAPI --> PaymentVerify["PaymentVerification (abstracted provider integration)"]
  UserAPI --> UserController["UserController"]
  PlansAPI --> MembershipController["MembershipController"]
  PurchaseAPI --> MembershipFlow["Membership Purchase Flow"]
  MembershipFlow --> UserModel["User Model (MongoDB)"]
  MembershipFlow --> MembershipModel["Membership Model (MongoDB)"]
  MembershipFlow --> MembershipCard["MembershipCard (optional RFID linkage)"]
```

- **Key responsibilities**
  - Mobile app: present membership status, plans, and guide user through selecting a plan and confirming purchase.
  - Backend: own membership data, enforce RBAC, verify payment (at least via an abstracted verification step), and update user membership state in a controlled, auditable, and as-atomic-as-possible way.

## Data Models
**What data do we need to manage?**

- **User membership portion (from `User` model)**
  - `user_id`
  - `membership_plan`:
    - `status` (e.g. `"yes"` / `"no"`)
    - `plan` (reference to `Membership` document)
    - `start_date`
    - `end_date` (optional)
  - `rfid_cards` (array of strings, if tied to membership cards).

- **Membership plan (`Membership` model)**
  - `membership_id` or `_id`
  - `name`
  - `description`
  - `price` / billing model
  - `duration` (e.g. number of days/months the membership is valid)
  - `coverage_hours` (e.g. daily or weekly time windows covered by the plan)
  - Coverage rules (e.g. max hours, lots covered), as defined in backend.

- **Purchase request (for new endpoint)**
  - `user_id` (derived from JWT `sub`)
  - Selected `plan` identifier
  - Optional metadata (e.g. intended start date).
  - A future version may include a `payment_reference` or similar token that allows the backend to validate that payment has been completed before granting membership; in v1 this verification is assumed to happen upstream and is out of scope.

## API Design
**How do components communicate?**

- **Existing endpoints used by mobile**
  - `GET /users/:uid`
    - Returns user profile including `membership_plan` and possibly `rfid_cards`.
  - `GET /api/memberships`
    - Returns list of available membership plans.
  - `GET /api/memberships/:id`
    - Returns details for a specific plan.

- **New endpoint(s) for mobile membership actions**
  - `POST /api/memberships/:id/purchase`
  - Authenticated as `role: "user"`.
  - Request: `{ start_date?: string }` (minimum: selected plan ID comes from URL). Future versions may extend this with payment-related metadata.
  - Behavior:
      - Validates that the plan exists and is purchasable.
      - Assumes that payment has already been verified by the time this endpoint is called (no direct payment gateway integration in v1).
      - Updates the user’s `membership_plan` using existing `grant-membership` logic (or calls into the same service), computing `start_date`/`end_date` from the plan’s `duration` when not explicitly provided.
      - Optionally deals with RFID assignment strategy (auto or separate flow) via `grant-membership`.
    - Response: updated user membership snapshot or a purchase confirmation object.

## Component Breakdown
**What are the major building blocks?**

- **Backend**
  - `UserController` (existing) for reading membership status.
  - `MembershipController` (existing) for listing plans.
  - New purchase handler wired either in `MembershipController` or a dedicated controller, reusing `grant-membership` logic.

- **Mobile**
  - API:
    - `getCurrentUserWithMembership(uid)`
    - `getMembershipPlans()`
    - `getMembershipPlanById(id)`
    - `purchaseMembership(planId, payload)`
  - Screens:
    - `MembershipOverviewScreen` — shows current membership status and summary.
    - `MembershipPlansScreen` — lists plans for selection.
    - `MembershipPurchaseScreen` — confirmation/summary and final purchase action, including clear success/failure states and a nearby "Report an issue" action when the backend reports a failure after payment.
  - Components:
    - `MembershipStatusCard`, `PlanCard`, `PlanDetailModal`.

## Design Decisions
**Why did we choose this approach?**

- Reuse existing `User` membership structure and `Membership` models to avoid diverging data representations.
- Introduce a focused `purchase` endpoint rather than exposing admin-only operations directly to mobile clients.
- Keep initial scope limited to membership state changes without bundling in provider-specific online payment integration; in v1 we assume payment has been successfully verified by an upstream flow before calling the purchase endpoint, and we can add an explicit verification hook (`payment_reference` + verification step) in a future iteration if needed.
- Ensure operator-only details such as raw RFID/membership card identifiers remain on the backend/admin tools and are not exposed in the mobile UI, aligning with privacy and non-goals.

## Non-Functional Requirements
**How should the system perform?**

- **Performance**
  - Membership reads are lightweight (single user lookup + simple plan queries).
  - Purchase endpoint should perform minimal operations: validate, update membership, optionally assign RFID.
- **Security**
  - Enforce that a user can only modify their own membership state via the purchase endpoint.
  - Preserve admin-only flows for granting membership on behalf of users or doing overrides.
- **Reliability**
  - On membership changes, ensure updates are atomic enough to avoid partially applied state (e.g. membership without proper plan reference), especially around the boundary between payment confirmation and membership update.
  - If a failure occurs after payment confirmation but before membership is granted, the backend should return a clear error to the app so the UI can show an explicit failure state and present a "Report an issue" action close to the payment context.

