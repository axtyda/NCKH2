---
phase: design
title: Lookup-by-RFID API for Session Exit – Design
description: Design for an endpoint that looks up ongoing sessions by RFID at exit
---

# System Design & Architecture

## Architecture Overview
**What is the high-level system structure?**

- The new feature extends the existing **SessionController** and **SessionRoutes** to add a dedicated **lookup-by-RFID** endpoint alongside `lookupByPlate`.
- Flow:
  - Exit device / operator UI scans an RFID card.
  - Client calls the new endpoint with the RFID (and optional `lot_id`).
  - Backend resolves the RFID to a **user context** using `SessionService.resolveUserFromRfid`.
  - Backend queries `Session` for **ongoing** sessions for that user (and lot, if specified).
  - Backend returns session information without changing any session state.

```mermaid
flowchart LR
  ExitDevice -->|HTTP + RFID| API["/api/sessions/lookup-by-rfid"]
  API -->|authenticate| SessionRoutes
  SessionRoutes --> SessionController
  SessionController --> SessionService
  SessionService --> User
  SessionService --> GuestCard
  SessionController --> Session
  SessionController --> Lot
```

Key components and responsibilities:
- `SessionRoutes`:
  - Registers `GET /api/sessions/lookup-by-rfid` before `/:session_id`.
- `SessionController.lookupByRfid` (new handler):
  - Validates input (RFID required, optional `lot_id`).
  - Uses `SessionService.resolveUserFromRfid` to map RFID → `User`.
  - Queries `Session` for `status='ongoing'` and that `user_id` (and `lot_id` when provided).
  - Returns matching sessions + metadata.
- `SessionService.resolveUserFromRfid` (existing):
  - Handles GuestCard vs member RFID and `DEFAULT_GUEST_USER_ID`.

## Data Models
**What data do we need to manage?**

Core entities:
- `User`:
  - `user_id`, `membership_plan`, `rfid_cards` (for members).
- `GuestCard`:
  - `card_id`, `status`.
- `Session`:
  - `session_id`, `RFID?`, `user_id`, `lot_id`, `status`, `license_plate`, `anpr`, `bill`, `events`, etc.
- `Lot`:
  - `lot_id`, `lotName`, `capacity`, `ongoing_count`.

Relationships:
- Guest RFID:
  - `GuestCard.card_id` = scanned RFID → `DEFAULT_GUEST_USER_ID` → `User.user_id`.
- Member RFID:
  - `User.rfid_cards` contains scanned RFID.
- Sessions:
  - `Session.user_id` links back to `User.user_id`.
  - `Session.lot_id` links to `Lot.lot_id`.

Data flow:
- Input: `rfid`, optional `lot_id`.
- Service:
  - Resolves RFID to `User`.
  - Uses `user.user_id` and `lot_id` to query `Session`.
- Output:
  - Zero or more **ongoing** `Session` docs, with `user` and `lot` attached in-memory using the existing **`attachUserAndLotToSessions`** helper (same as `lookupByPlate` and `getStaleUnpaid`), or a clear “no ongoing session” message.

## API Design
**How do components communicate?**

New endpoint:
- **Method**: `GET`
- **Route**: `/api/sessions/lookup-by-rfid`
- **Auth**: Same `authenticate` middleware as other session routes.

Query parameters:
- `rfid` *(required)*: string, RFID value from scanner.
- `lot_id` *(optional)*: string, current lot identifier to narrow search.

Example request:
- `GET /api/sessions/lookup-by-rfid?rfid=CARD-GUEST-001&lot_id=LOT-1`

Response formats:
- **Success – one or more ongoing sessions:**
  - `200 OK`
  - Body:
    - `message`: `"Ongoing sessions found for RFID"` (or similar).
    - `data`: array of session objects with attached `user` and `lot` (via `attachUserAndLotToSessions`).
- **Success – no ongoing sessions (valid RFID, no active session):**
  - `200 OK` with:
    - `message`: `"No ongoing session for this RFID"`
    - `data`: `[]`
  - Allows operators to distinguish "card known but not in use" from "card unknown" without using 404 for a successful lookup.
- **Unknown RFID (no GuestCard / member card match):**
  - `400 Bad Request` with body e.g. `{ "message": "Unknown RFID card" }`.
  - Implemented by passing through `ApiError` from `SessionService.resolveUserFromRfid` (which throws for unknown RFID); `errorHandler` maps it to 400.

Authentication/authorization:
- Uses existing JWT-based `authenticate` middleware.
- Endpoint is intended for **kiosk/admin/guard** callers; if stricter RBAC is needed, we can wrap with an additional middleware later.

## Component Breakdown
**What are the major building blocks?**

Backend modules:
- `backend/controllers/SessionController.js`
  - New `lookupByRfid` handler; reuses existing **`attachUserAndLotToSessions`** to attach user and lot to each session in the response.
- `backend/routes/SessionRoutes.js`
  - New route wiring `GET /lookup-by-rfid` to `lookupByRfid`, registered before `/:session_id`.
- `backend/services/SessionService.js`
  - Reused `resolveUserFromRfid` for consistent guest/member resolution.

No frontend components are designed here; consumers are generic HTTP clients (kiosks, admin UI, etc).

## Design Decisions
**Why did we choose this approach?**

- **Reuse existing service logic**:
  - Use `SessionService.resolveUserFromRfid` instead of duplicating RFID resolution logic in the controller.
- **Lookup-only endpoint**:
  - RFID scan **does not change session state** (no exit, no billing) to keep behavior safe and predictable.
- **Ongoing-only scope**:
  - Narrowing to `status='ongoing'` aligns with the primary use case: verifying vehicles currently inside / exiting.
- **RFID-only matching**:
  - Per requirements, RFID alone is sufficient; plate remains complementary via `lookupByPlate`.

Alternatives considered:
- Overloading `exitFlow` to accept `rfid` instead of `session_id`:
  - Rejected: couples lookup and state change, harder to reason about, risk of accidental exits.
- Storing sessions keyed directly by RFID:
  - Rejected for now: breaks existing `user_id`-centric design and partial unique index on `(user_id, lot_id, status='ongoing')`.

## Non-Functional Requirements
**How should the system perform?**

Performance:
- Lookup should be **fast**: one RFID → one user lookup + one session query + optional lot lookup.
- Use `.select()` to avoid loading heavy fields (e.g., `events`, `media`) if detailed history isn’t required in the response.

Scalability:
- Queries are scoped by `user_id`, `status='ongoing'`, and optionally `lot_id`, which are all indexed or low-cardinality.

Security:
- Only authenticated callers can access the endpoint.
- No sensitive data (e.g., password hashes) returned; responses limited to session, user profile basics, and lot info.

Reliability:
- Errors use centralized `errorHandler` via `next(error)`.
- Unknown or misconfigured `DEFAULT_GUEST_USER_ID` surfaces as clear 4xx/5xx errors via `ApiError`, consistent with other flows.

