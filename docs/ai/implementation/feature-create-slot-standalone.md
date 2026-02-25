---
phase: implementation
title: Implementation Guide - Create Slot Standalone
description: Technical implementation notes and patterns for standalone slot creation
---

# Implementation Guide — Create Slot Standalone

## Related knowledge docs

The following implementation knowledge files describe the current lot/zone/slot behavior and have been updated to include standalone slot creation:

- **`knowledge-lot-zone-slots.md`** — Slot creation flows (create zone with slots + **standalone create slot**), read/update, dependencies (lotHelpers including `normalizeSlotPosition`, `canAddSlotToZone`), and sequence diagrams.
- **`knowledge-zone-controller.md`** — ZoneController exports table (including `createSlotStandalone`), auth (requireAdmin for POST slots), dependencies (lotConcurrency, lotHelpers), and route layout.
- **`knowledge-backend.md`** — Route mount points and security (requireAdmin); route nesting diagram includes createSlotStandalone.
- **`knowledge-lot-controller.md`** — Related section references ZoneController’s POST slots endpoint.

## Development Setup
**How do we get started?**

- Ensure backend dependencies are installed in `backend/`:
  - `cd backend && npm install`
- Configure environment as per existing backend `.env` and root `README.md`.
- **First admin:** Run `node scripts/seedAdmin.js` from `backend/` to create a test admin (see root README and any backend knowledge docs).
- Verify backend starts successfully:
  - `cd backend && npm start`

## Code Structure
**How is the code organized?**

- `backend/controllers/` — Express controllers (e.g., `ZoneController`, `LotController`, `UserController`, etc.).
- `backend/models/` — Data models for lots, zones, slots, and related entities.
- `backend/lib/` — Shared helpers (e.g., `lotHelpers.js` for lot/zone logic).
- `backend/routes/` — Route definitions mapping HTTP endpoints to controllers and middleware.
- `backend/__tests__/` — Unit and integration tests.

## Task 1.1 outcome: existing lot/zone/slot capabilities

- **Lot model** (`backend/models/Lot.js`): Slots are **embedded** in `Lot.zones[*].mapLayout.slots[*]`. Slot schema has `position: { row, column }` (required). Map API `position: { x, y }` to `position: { row: y, column: x }` (or document x=column, y=row); no schema change needed.
- **ZoneController**: Add new handler (e.g. `createSlotStandalone`) here. Use `getZoneFromLot`, `saveLotWithRetry`; new helpers in lotHelpers for capacity and grid conflict.
- **Route:** `POST /api/lots/:lot_id/zones/:zone_id/slots` in `zoneRoutes.js`. Use `authenticate` + `requireAdmin` (`backend/middleware/auth.js`).
- **lotHelpers:** Add `canAddSlotToZone(lot, zone, position)` (capacity: total slots in lot ≤ lot.capacity; no duplicate row/column in zone). Optional: `normalizeSlotPosition(body)` to map body `x`/`y` to `row`/`column`.

## Implementation Notes
**Key technical details to remember:**

### Core Features

- **Standalone slot creation endpoint**
  - Handler in **ZoneController** (`createSlotStandalone`). Route: **POST /api/lots/:lot_id/zones/:zone_id/slots** with `requireAdmin`. Delegate to lotHelpers for zone lookup, capacity check, and grid conflict check.
- **Model and helper changes**
  - Slot already has `position: { row, column }`. Accept API `position: { x, y }` and store as `position: { row: y, column: x }`.
  - In **lotHelpers.js** add `canAddSlotToZone(lot, zone, position)` and optionally `normalizeSlotPosition(body)`.

### Patterns & Best Practices

- Keep controller logic **thin**; move complex rules into helpers/models.
- Follow existing **error response patterns** and HTTP status codes.
- Reuse logging utilities for both success and failure paths of slot creation.

## Integration Points
**How do pieces connect?**

- **Routes → Controllers → Helpers → Models → DB**
  - Route receives the request and runs auth middleware.
  - Controller validates input and calls helpers for business rules.
  - Helpers and models perform DB operations and return results or errors.
- Any admin UI or API client should call the new endpoint with the agreed payload shape.

## Error Handling
**How do we handle failures?**

- Validate:
  - User role (must be admin).
  - Zone existence and active state.
  - Slot payload schema (type, status, etc.).
  - Layout/position conflicts within the zone.
- Return:
  - `400` for invalid input or impossible placement.
  - `403` for unauthorized/forbidden.
  - `404` when zone cannot be found or used.
  - Include clear, structured error messages for the UI.

## Performance Considerations
**How do we keep it fast?**

- Ensure queries used for layout/conflict checks are **indexed by zoneId** and any layout fields.
- Limit per-request logic to what is necessary to validate and persist a single slot.
- Consider batching only in a future iteration if needed; for now keep the implementation simple and robust.

## Security Notes
**What security measures are in place?**

- Enforce **admin-only** access with existing auth middleware.
- Sanitize and validate user-supplied fields (names, labels, coordinates).
- Rely on existing logging/monitoring to track suspicious or repeated failures.

