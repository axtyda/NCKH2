---
phase: design
title: System Design & Architecture
description: Define the technical architecture, components, and data models
---

# System Design & Architecture — Mobile History & Receipts

## Architecture Overview
**What is the high-level system structure?**

- React Native mobile client uses authenticated requests (user JWT) to call existing session APIs for listing and viewing parking sessions.
- An auth middleware validates the JWT, attaches `req.user` (including `id`, `role`, and membership state), and enforces that only members with at least one membership (RFID issued) can access the history/receipts feature.
- Backend filters sessions by `req.user.id` for non-admin roles and returns only the fields needed by the mobile UI.

```mermaid
graph TD
  MobileApp["React Native App"] -->|HTTPS + JWT| AuthMW["Auth & Membership Guard"]
  AuthMW --> SessionsAPI["/api/sessions"]
  AuthMW --> SessionDetailAPI["/api/sessions/:session_id"]
  SessionsAPI --> SessionController["SessionController"]
  SessionDetailAPI --> SessionController
  SessionController --> SessionModel["Session Model (MongoDB)"]
```

- **Key responsibilities**
  - Mobile app: present a history list and detailed receipt view, with pagination and basic filters; hide or disable the feature entirely if membership requirements are not met.
  - Backend: enforce access control and membership gating, paginate results, and return coherent, safe representations of session and billing data.

## Data Models
**What data do we need to manage?**

- **MobileSessionSummary DTO (for history list)**
  - `id: string` — session identifier.
  - `lotId: string`
  - `lotName: string`
  - `vehiclePlate: string`
  - `startTime: string` (ISO 8601)
  - `endTime?: string` (ISO 8601, undefined/nullable if ongoing)
  - `status: "ongoing" | "complete" | "cancelled"` (subset of backend status enum).
  - `billStatus: "unpaid" | "paid" | "pending"`
  - `totalAmount: number` (final amount charged to user, may be `0` if fully covered by membership).
  - `currency: string`
  - `membershipCovered: boolean` (true when membership/discount covers all or part of the charge).

- **MobileSessionDetail DTO (for receipt view)**
  - All `MobileSessionSummary` fields, plus:
  - `durationMinutes: number`
  - `rateLabel: string` (e.g. human-readable tariff or plan name).
  - `receipt: {`
  - `  amount: number` (total charged; may be `0`). 
  - `  listPrice: number` (before membership/discount).
  - `  discountAmount: number` (how much membership/discount covered).
  - `  method: "membership" | "card" | "cash" | "wallet" | "other"`
  - `  transactionId?: string`
  - `  createdAt: string` (ISO 8601)
  - `}`
  - Implementation detail: these DTOs are produced by a projection/transform layer that reads from the existing `Session` model but hides internal fields such as event logs, raw billing steps, and technical metadata.

## API Design
**How do components communicate?**

- **Existing endpoints used by mobile**
  - `GET /api/sessions`
    - Query parameters:
      - `status` (e.g. `complete` to show only finished sessions).
      - Pagination queries (per existing implementation, e.g. `page`, `limit`).
      - Optional filters reused from existing API (e.g. date range) if available.
    - Response:
      - Session list filtered by authenticated user for non-admin roles, projected into `MobileSessionSummary[]` with pagination metadata.
  - `GET /api/sessions/:session_id`
    - Returns a single session projected into `MobileSessionDetail`, subject to access control and membership checks.

- **Authentication, authorization, and membership gating**
  - All mobile calls to these endpoints must include a valid user JWT.
  - Middleware verifies the token, loads user membership state, and:
    - Returns `401` for invalid/expired tokens.
    - Returns `403` (or a feature-disabled error code) for authenticated users who do not yet have any membership / RFID issued.
  - Controllers enforce that non-admin users can only access sessions where `session.userId === req.user.id`.

- **Response shaping**
  - A projection/transform layer in the controller (or a separate mapper module) converts full `Session` documents into `MobileSessionSummary` / `MobileSessionDetail` DTOs to avoid leaking internal fields and to normalize amounts, currencies, and labels for the mobile UI.

## Component Breakdown
**What are the major building blocks?**

- **Backend**
  - Existing `SessionController` and `Session` model.
  - Optional helper to map full Session documents to mobile DTO shape.

- **Mobile**
  - API client:
    - `getUserSessions(params)` — wraps `GET /api/sessions`.
    - `getSessionById(id)` — wraps `GET /api/sessions/:session_id`.
  - Screens:
    - `HistoryListScreen` — lists sessions with summary info.
    - `SessionDetailScreen` — shows receipt detail for a selected session.
  - Components:
    - `SessionListItem`, `ReceiptDetailCard`, date/amount formatters.

## Design Decisions
**Why did we choose this approach?**

- Reuse the existing session module and its security model, rather than create mobile-specific history endpoints.
- Use paginated list and on-demand detail fetch to avoid overfetching, especially for users with many historical sessions.
- Keep UI responsibilities on the client (formatting dates, amounts, labels) while keeping billing computation strictly backend-side.

## Non-Functional Requirements
**How should the system perform?**

- **Performance**
  - History list queries should be index-backed to handle users with many sessions (e.g. compound index on `userId`, `startTime`, and `status` depending on existing schema).
  - Responses must be paginated to avoid large payloads.
  - Target: first page of history (for a user with up to ~200 sessions) should load within ~2 seconds on a typical mobile network; subsequent pages should load within ~1.5 seconds under normal load.
- **Security**
  - Enforce strict resource-level authorization so users only see their own sessions.
  - Do not expose internal session events or technical metadata in mobile responses unless needed.
  - Ensure membership state is validated before allowing access to history/receipts.
- **Reliability**
  - Handle missing or partially filled receipt data gracefully (e.g. unpaid sessions with no receipt yet).
  - Define consistent error responses for auth failures, membership gating, and backend errors so the mobile client can show appropriate messages (e.g. “feature available after first membership purchase”).
- **Observability**
  - Add logging/metrics for history and detail queries (latency, error rates, response sizes) to verify performance and help troubleshoot issues in production.

