---
phase: implementation
title: Implementation Guide - Floor Logic for Zone
description: Technical implementation notes for multi-floor zone floor logic
---

# Implementation Guide — Floor Logic for Zone

## Development Setup
**How do we get started?**

- Ensure the backend server and MongoDB are running (see root `README.md`).
- Confirm existing lot/zone APIs are working:
  - `POST /api/lots` (LotController).
  - `POST /api/lots/:lot_id/zones` (ZoneController).
- **First admin:** Run `node scripts/seedAdmin.js` from `backend/` to create a test admin (see root README and `knowledge-backend.md`).

## Code Structure
**How is the code organized?**

- `backend/models/Lot.js`
  - Defines `LotSchema` and `ZoneSchema` including `floor: Number`.
- `backend/controllers/ZoneController.js`
  - `createZone` + `buildNewZone` are the primary entry points for creating zones and assigning floors.
- `backend/lib/lotHelpers.js` (proposed location)
  - New helper `resolveZoneFloor(lot, body)` encapsulating floor resolution rules.
- `backend/lib/lotConcurrency.js`
  - `saveLotWithRetry` used by `createZone` for concurrency-safe writes.

## Implementation Notes
**Key technical details to remember:**

### Core Features

- **Feature 1: Floor resolution helper**
  - Implemented as `resolveZoneFloor(lot, body)` in `backend/lib/lotHelpers.js`:
    - Accepts the current `lot` document and the `req.body` for zone creation.
    - If `body.floor` is a valid integer, returns it as-is.
    - Otherwise, uses `body.floorIntent` (if provided) and existing `lot.zones` to compute a floor:
      - `"auto-next-upper"` → `max(existingFloors) + 1` (or `1` if there are no zones yet).
      - `"auto-next-lower"`:
        - If there are **no floors at all**, returns `-1`.
        - If there are **only non-negative floors**, returns `-1` (first underground).
        - If there are existing negative floors, returns `min(existingFloors) - 1` (extends basement levels).
      - Fallback (no intent) → `1` (backwards compatible when neither `floor` nor `floorIntent` is provided).

- **Feature 2: Integrate helper into zone creation**
  - `buildNewZone` in `ZoneController` now sets:
    - `floor: resolveZoneFloor(lot, body)` (instead of `body.floor ?? 1`), so all new zones go through the shared helper.
  - The helper is pure with respect to its inputs and safe to re-run inside `saveLotWithRetry` when mutations are reapplied on a fresh `lot`.

- **Feature 3: Request validation**
  - `createZone` performs early validation before `Lot.findOne`:
    - Coerces `body.floor` via `Number(...)` and ensures it is a finite integer; otherwise returns `400` with `"Invalid floor: must be an integer number"`.
    - Ensures `body.floorIntent`, if present, is a string and in the allowed set (`"auto-next-upper"`, `"auto-next-lower"`); otherwise returns `400` with a message listing the allowed values.
  - Valid combinations (e.g., integer `floor` plus allowed `floorIntent`) pass validation and proceed to `Lot.findOne` and zone creation.

### Patterns & Best Practices

### Patterns & Best Practices

- Keep floor logic **centralized** in the helper to avoid duplication in future controllers or scripts that might need to create zones.
- Preserve existing concurrency behavior by continuing to use `saveLotWithRetry` for zone creation and avoiding extra database round-trips.
- Avoid surprising auto-changes:
  - Never override an explicit `floor` provided by the client.
  - Only use auto-next behavior when `floor` is missing and an intent flag is set.

## Integration Points
**How do pieces connect?**

- `ZoneController.createZone` → request validation → `buildNewZone` → `resolveZoneFloor` → `Lot` model (`saveLotWithRetry`).
- Future consumers (e.g., admin scripts) that programmatically create zones can also call `resolveZoneFloor` for consistency.

## Testing Notes
**How is this feature verified?**

- **Unit tests (Jest)**
  - `backend/__tests__/lotHelpers.resolveZoneFloor.test.js`:
    - Covers explicit floor, defaults, auto-next-upper, auto-next-lower for positive-only floors, and extension of negative floors.
  - `backend/__tests__/ZoneController.createZone.validation.test.js`:
    - Covers invalid `floor`, invalid `floorIntent`, and a valid combination that reaches `Lot.findOne`.

- **Integration tests (supertest)**
  - `backend/__tests__/zones.floor.integration.test.js`:
    - Uses an in-memory Express app with `zoneRoutes` to exercise `POST /api/lots/:lot_id/zones` and `GET /api/lots/:lot_id/zones` against a real MongoDB.
    - Verifies default floor, auto-next-upper, auto-next-lower, and explicit negative floor behavior end-to-end.

## Error Handling
**How do we handle failures?**

- If `floor` or `floorIntent` is invalid:
  - Respond with `400 Bad Request` and a helpful message (e.g., "floor must be an integer" or "floorIntent must be one of ...").
- If `saveLotWithRetry` raises `ConcurrentModificationError` (race while creating zones):
  - Return `409 Conflict` and include a message that the client may retry with updated context.
- Log unexpected errors using the same pattern as existing controllers (`console.error(...)`) and respond with `500` where appropriate.

## Performance Considerations
**How do we keep it fast?**

- Floor computation only scans `lot.zones` (held in memory after fetching the lot).
- No additional indexes or collections are required.
- Reuse the existing lot query performed at the start of `createZone`; do not add extra queries solely for floor resolution.

## Security Notes
**What security measures are in place?**

- All zone routes continue to be protected by the `authenticate` middleware.
- Input validation on `floor` and `floorIntent` reduces risk of bad data and ensures predictable floor behavior.

