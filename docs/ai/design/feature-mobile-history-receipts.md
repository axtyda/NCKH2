---
phase: design
title: System Design & Architecture
description: Define the technical architecture, components, and data models
---

# System Design & Architecture — Mobile History & Receipts

## Architecture Overview
**What is the high-level system structure?**

- React Native mobile client uses authenticated requests (user JWT) to call existing session APIs for listing and viewing parking sessions.
- Backend filters sessions by `req.user.id` for non-admin roles and returns only the fields needed by the mobile UI.

```mermaid
graph TD
  MobileApp["React Native App"] -->|HTTPS + JWT| SessionsAPI["/api/sessions"]
  MobileApp --> SessionDetailAPI["/api/sessions/:session_id"]
  SessionsAPI --> SessionController["SessionController"]
  SessionDetailAPI --> SessionController
  SessionController --> SessionModel["Session Model (MongoDB)"]
```

- **Key responsibilities**
  - Mobile app: present a history list and detailed receipt view, with pagination and basic filters.
  - Backend: enforce access control, paginate results, and return coherent, safe representations of session and billing data.

## Data Models
**What data do we need to manage?**

- **Session summary (for history list)**
  - `session_id`
  - `lot_id`, `lot_name`
  - `vehicle_plate` (or equivalent)
  - `start_time`, `end_time`
  - `status` (e.g. `ongoing`, `complete`)
  - `bill.status` (e.g. `unpaid`, `paid`)
  - `bill.total_amount` (derived from `bill` / `bill.receipt`)

- **Session detail (for receipt view)**
  - All summary fields, plus:
  - Full `bill` object (amount, currency, computed_at, etc. as appropriate for UI).
  - `bill.receipt` (amount, method, transaction_id, createdAt).
  - Optional: more contextual data such as duration, rate used, membership coverage flag.

## API Design
**How do components communicate?**

- **Existing endpoints used by mobile**
  - `GET /api/sessions`
    - Query parameters:
      - `status` (e.g. `complete` to show only finished sessions).
      - Pagination queries (per existing implementation, e.g. `page`, `limit`).
    - Response:
      - Session list filtered by authenticated user for non-admin roles.
  - `GET /api/sessions/:session_id`
    - Returns a single session with full bill/receipt data, subject to access control.

- **Optional response shaping**
  - Consider adding projection/transform layer in controller or a DTO-style function for “mobile-safe” session representations to avoid leaking internal fields.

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
  - History list queries should be index-backed to handle users with many sessions.
  - Responses should be paginated to avoid large payloads.
- **Security**
  - Enforce strict resource-level authorization so users only see their own sessions.
  - Do not expose internal session events or technical metadata in mobile responses unless needed.
- **Reliability**
  - Handle missing or partially filled receipt data gracefully (e.g. unpaid sessions with no receipt yet).

