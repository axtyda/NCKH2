---
phase: implementation
title: Lookup-by-RFID API for Session Exit – Implementation Guide
description: Implementation notes for adding an RFID-based lookup endpoint for ongoing sessions
---

# Implementation Guide

## Development Setup
**How do we get started?**

- Ensure backend dependencies are installed and MongoDB is running. **MongoDB can be standalone** (no replica set): complete session and exit flows use `runWithOptionalTransaction` and work on both replica set and standalone.
- Configure `.env` based on `backend/.env.example`, including:
  - `MONGODB_URI`, `JWT_SECRET`, `DEFAULT_GUEST_USER_ID`.
  - Demo RFID settings from `seedDemoData.js` if you want local test data.
- Seed data (optional but recommended for manual testing):
  - `cd backend && node scripts/seedAdmin.js`
  - `cd backend && node scripts/seedDemoData.js`

## Code Structure
**How is the code organized?**

- `backend/controllers/SessionController.js`:
  - Holds existing session handlers (`createSession`, `lookupByPlate`, `exitFlow`, etc.).
  - New handler will be added here: `lookupByRfid`.
- `backend/routes/SessionRoutes.js`:
  - Defines `/api/sessions` routes mounted in `backend/server.js`.
  - New route: `GET /api/sessions/lookup-by-rfid`.
- `backend/services/SessionService.js`:
  - Contains `resolveUserFromRfid`, `computeGuestBill`, etc.
  - We will reuse `resolveUserFromRfid` instead of duplicating RFID logic.

## Implementation Notes
**Key technical details to remember:**

### Core Features

- `lookupByRfid` handler (in `SessionController.js`):
  - Read `rfid` and optional `lot_id` from `req.query`.
  - Validate that `rfid` is present; if not, return `400` with `{ message: 'Missing rfid parameter' }`.
  - Call `SessionService.resolveUserFromRfid(rfid)`:
    - Handles GuestCard vs member RFID, `DEFAULT_GUEST_USER_ID`, and membership checks.
  - Build a query for `Session.find({ user_id: user.user_id, status: 'ongoing' })`:
    - If `lot_id` is provided, include it in the filter.
  - Apply `.select(LIST_SELECT_EXCLUDE)` if such a constant already exists (mirroring `lookupByPlate` and `getStaleUnpaid`).
  - Optionally attach `user` and `lot` to each session using existing helper (if available).
  - Return:
    - `200` with `{ message, data: [...] }`, where `data` is an array (possibly empty).
    - Distinguish between “no ongoing session” and “unknown RFID” by relying on `resolveUserFromRfid` (unknown RFID will throw `ApiError`).

- `SessionRoutes.js` wiring:
  - Add `router.get("/lookup-by-rfid", lookupByRfid);`
  - Ensure this route is defined **before** `router.get("/:session_id", ...)` to avoid being interpreted as a `session_id`.

### Patterns & Best Practices

- Use the centralized `errorHandler` by passing errors to `next(error)` instead of sending inconsistent error responses from the controller.
- Log requests using the existing `logger` pattern used in `SessionController` (include `requestId`, `method`, `path` where useful).
- Keep response schema consistent: `{ message, data? }`.

## Integration Points
**How do pieces connect?**

- Entry side:
  - Guests and members already enter via `createSession` / `guestEntry` with RFID, populating `user_id` and `lot_id`.
- Exit lookup:
  - New `lookupByRfid` endpoint uses the same RFID resolution logic and session model, but only reads data (no side effects).
- Exit completion:
  - After lookup, clients can still call `exitFlow` or `calculateExitBill` + `processPayment` using the returned `session_id`.

## Error Handling
**How do we handle failures?**

- Validation errors (missing `rfid`) → `400` with `{ message: 'Missing rfid parameter' }`.
- Unknown RFID or inactive member cards:
  - `SessionService.resolveUserFromRfid` throws `ApiError` (400/404), which is passed to `next(error)` and formatted by `errorHandler`.
- Database errors:
  - Surface as `500` via centralized `errorHandler` with logging.

## Performance Considerations
**How do we keep it fast?**

- Limit query to:
  - `status: 'ongoing'`
  - `user_id` resolved from RFID
  - `lot_id` when provided
- Exclude large fields using `.select()` as done in other listing endpoints.
- No aggregation or complex joins are needed; simple filters on indexed fields (`user_id`, `status`, `lot_id`) should be sufficient.

## Security Notes
**What security measures are in place?**

- Endpoint is behind `authenticate` middleware; only authenticated callers can read session details.
- No passwords or sensitive fields are exposed; optional user data returned should be limited to what’s already exposed by other session endpoints.
- Consider adding RBAC (e.g., `requireRole(['admin', 'kiosk'])`) if we later want only specific roles to access RFID lookup at exit.

