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
  - Initiate membership purchase/upgrade through a dedicated endpoint that leverages existing membership logic.

```mermaid
graph TD
  MobileApp["React Native App"] -->|HTTPS + JWT| UserAPI["/users/:uid"]
  MobileApp --> PlansAPI["/api/memberships"]
  MobileApp --> PurchaseAPI["/api/memberships/:id/purchase (new)"]
  UserAPI --> UserController["UserController"]
  PlansAPI --> MembershipController["MembershipController"]
  PurchaseAPI --> MembershipFlow["Membership Purchase Flow"]
  MembershipFlow --> UserModel["User Model (MongoDB)"]
  MembershipFlow --> MembershipModel["Membership Model (MongoDB)"]
  MembershipFlow --> MembershipCard["MembershipCard (optional RFID linkage)"]
```

- **Key responsibilities**
  - Mobile app: present membership status, plans, and guide user through selecting a plan and confirming purchase.
  - Backend: own membership data, enforce RBAC, and update user membership state in a controlled, auditable way.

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
  - Coverage rules (e.g. max hours, lots covered), as defined in backend.

- **Purchase request (for new endpoint)**
  - `user_id` (derived from JWT `sub`)
  - Selected `plan` identifier
  - Optional metadata (e.g. intended start date, notes).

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
    - Request: `{ start_date?: string, notes?: string }` (minimum: selected plan ID comes from URL).
    - Behavior:
      - Validates that the plan exists and is purchasable.
      - Updates the user’s `membership_plan` using existing `grant-membership` logic (or calls into the same service).
      - Optionally deals with RFID assignment strategy (auto or separate flow).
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
    - `MembershipPurchaseScreen` — confirmation/summary and final purchase action.
  - Components:
    - `MembershipStatusCard`, `PlanCard`, `PlanDetailModal`.

## Design Decisions
**Why did we choose this approach?**

- Reuse existing `User` membership structure and `Membership` models to avoid diverging data representations.
- Introduce a focused `purchase` endpoint rather than exposing admin-only operations directly to mobile clients.
- Keep initial scope limited to membership state changes without bundling in full online payment integration.

## Non-Functional Requirements
**How should the system perform?**

- **Performance**
  - Membership reads are lightweight (single user lookup + simple plan queries).
  - Purchase endpoint should perform minimal operations: validate, update membership, optionally assign RFID.
- **Security**
  - Enforce that a user can only modify their own membership state via the purchase endpoint.
  - Preserve admin-only flows for granting membership on behalf of users or doing overrides.
- **Reliability**
  - On membership changes, ensure updates are atomic enough to avoid partially applied state (e.g. membership without proper plan reference).

