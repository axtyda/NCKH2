# Knowledge: Lot Controller

## Overview

**Entry point:** `backend/controllers/LotController.js`  
**Purpose:** Express controller that provides CRUD operations for the **Lot** resource (parking lots). It is the main API entry for creating, listing, retrieving by `lot_id`, updating, and deleting lots. All lot routes are protected by the `authenticate` middleware.  
**Language:** Node.js (CommonJS)  
**High-level behavior:** Receives HTTP requests from `LotRoutes`, validates or normalizes input (e.g. sort allowlist, pagination caps), interacts with the Mongoose `Lot` model, and returns JSON with consistent message/data (and pagination for list).

---

## Implementation Details

### Exports (handlers)

| Handler           | Method | Route (in LotRoutes) | Description |
|------------------|--------|------------------------|-------------|
| `createLot`      | POST   | `/`                    | Create a new lot; auto-generates `lot_id` if missing (LOT + last 8 chars of `_id`). |
| `getAllLots`     | GET    | `/`                    | List lots with pagination and configurable sort (allowlisted fields only). |
| `getLotByLotId`  | GET    | `/:lot_id`             | Get a single lot by `lot_id`. Returns 404 if not found. |
| `updateLot`      | PUT    | `/:lot_id`             | Update lot by `lot_id`; only lot-level fields are writable (see **PUT /api/lots/:lot_id contract** below). |
| `deleteLot`      | DELETE | `/:lot_id`             | **Archive** lot by `lot_id`; checks existence then marks `status = 'archived'` and sets `archived_at`. Idempotent if already archived. |

### Core logic and execution flow

- **createLot:** Reads `req.body` → `new Lot(lotData)` → if no `lot_id`, sets `lot_id = 'LOT' + _id.toString().slice(-8)` → `lot.save()` → 201 + `data: newLot`.
- **getAllLots:** Reads `page`, `limit`, `sort_by`, `sort_order`, `status` from `req.query` → validates `sort_by` against `ALLOWED_SORT_FIELDS` (default `created_at`) → uses `parsePage` / `parseLimit` for safe pagination → builds `query` so that by default only `status: 'active'` lots are returned; callers can pass `status=archived` or `status=all` to change this → `Promise.all([ Lot.find(query).sort().skip().limit(), Lot.countDocuments(query) ])` → 200 + `data` + `pagination`.
- **getLotByLotId / updateLot / deleteLot:** Resolve `lot_id` from `req.params` → `Lot.findOne({ lot_id })` (update/delete also use it for existence check) → 404 if missing; update builds a sanitized payload from an allowlist (see below) and uses `findOneAndUpdate` with `new: true, runValidators: true`; delete performs a **soft delete** by setting `status = 'archived'` and `archived_at = new Date()` and saving. If the lot is already archived, it returns 200 with a message indicating that the lot is already archived.

### Key patterns

- **Stable API identifier:** All operations key off `lot_id` (string), not MongoDB `_id`.
- **Sort allowlist:** `ALLOWED_SORT_FIELDS = ['created_at', 'updated_at', 'lotName', 'lot_id', 'address', 'capacity', 'ongoing_count', 'status']` to avoid sorting by arbitrary/user-controlled fields.
- **Pagination:** Uses `backend/lib/pagination` (`parsePage`, `parseLimit`) to cap `limit` (e.g. `PAGINATION_MAX_LIMIT` from env, default 100) and keep `page` ≥ 1.
- **Logging:** Each handler logs `req.method` and `req.originalUrl`; errors logged with `console.error`.
- **Response shape:** Success: `{ message, data? }`; list: adds `pagination: { current_page, total_pages, total_items, items_per_page }`. Errors: `{ message, error: error.message }` with appropriate status (404, 400, 500).

### Error handling

- Try/catch in every handler; 500 for create/getAll/getByLotId/delete on unexpected errors; 400 for update (e.g. validation). 404 when lot not found for get/update/delete.
- Validation errors from Mongoose (e.g. required fields) surface via `error.message` in the JSON response.

### Security and performance

- **Auth:** All lot routes are mounted under `app.use("/api/lots", authenticate, lotRoutes)` in `server.js`, so every handler runs after `authenticate`.
- **DoS mitigation:** List endpoint uses `parseLimit` so `limit` is capped by `PAGINATION_MAX_LIMIT`; sort field restricted to allowlist to avoid abuse.
- **Concurrency:** List uses `Promise.all` for find + count; no explicit locking in this controller (e.g. `ongoing_count` is managed elsewhere, e.g. sessions).

---

## Dependencies

### Incoming (what LotController uses)

| Dependency | Type | Usage |
|------------|------|--------|
| `../models/Lot` | Internal | Mongoose model for CRUD and schema (lot_id, lotName, address, capacity, ongoing_count, zones, timestamps). |
| `mongoose` | External | Required by Lot model; controller does not use it directly. |
| `../lib/pagination` | Internal | `parseLimit(raw, defaultLimit)` → `{ limit, maxLimit }`; `parsePage(raw, defaultPage)` → 1-based page number. |

### Outgoing (who uses LotController)

| Consumer | Usage |
|----------|--------|
| `backend/routes/LotRoutes.js` | Mounts the five handlers on GET/POST/GET/PUT/DELETE; router is used as `lotRoutes` in server. |
| `backend/server.js` | `app.use("/api/lots", authenticate, lotRoutes)` — all `/api/lots` and `/api/lots/:lot_id` go through this controller (zones are under a separate router at `/api/lots/:lot_id/zones`). |

### Related (same domain, not direct imports)

- **SessionController:** Fetches lots by `lot_id` to populate session list (lots as lookup).
- **ZoneController / zoneRoutes:** Mounted at `/api/lots/:lot_id/zones` — zones are sub-resources of a lot (Lot schema embeds `zones`). ZoneController also provides **POST** `/api/lots/:lot_id/zones/:zone_id/slots` (admin only) to create a single slot in an existing zone (standalone slot creation); see `knowledge-lot-zone-slots.md` and `knowledge-zone-controller.md`.
- **GuidanceController / KioskController:** Use lot (and its zones/slots) for available slots and wayfinding; they typically load a lot by `lot_id` via the Lot model or similar.

---

## Visual Diagrams

### Request flow (high level)

```mermaid
flowchart LR
  Client -->|HTTP| server
  server -->|authenticate| lotRoutes
  lotRoutes --> LotController
  LotController --> Lot
  Lot --> MongoDB
```

### LotController → dependencies (depth 2)

```mermaid
flowchart TD
  LC[LotController]
  Lot[models/Lot]
  Pagination[lib/pagination]
  LC --> Lot
  LC --> Pagination
  Lot --> Mongoose[mongoose]
  Pagination --> Env[PAGINATION_MAX_LIMIT]
```

### List flow (getAllLots)

```mermaid
sequenceDiagram
  participant R as LotRoutes
  participant C as LotController
  participant P as lib/pagination
  participant L as Lot model
  R->>C: GET /?page&limit&sort_by&sort_order
  C->>C: Allowlist sort_by
  C->>P: parsePage, parseLimit
  P-->>C: pageNum, limitNum
  C->>L: find().sort().skip().limit()
  C->>L: countDocuments()
  L-->>C: lots, total
  C-->>R: 200 + data + pagination
```

---

## Additional Insights

- **updateLot status:** On failure, the controller returns 400; if the failure is a DB/server error (e.g. connection), consider 500 for consistency with other handlers.
- **Idempotency:** Delete (soft delete) checks existence, then archives the lot; repeated calls return 200 and indicate the lot is already archived — idempotent behavior suitable for REST.
- **Create and lot_id:** If the client sends `lot_id`, it is used (and must be unique per Lot schema); otherwise the controller generates one. The generated format is stable and readable (LOT + 8 hex chars from `_id`).
- **Zones/slots:** Lot document embeds zones (and zones embed mapLayout/slots). This controller does not modify zones; that is done via ZoneController and zone routes under `/api/lots/:lot_id/zones`.

### PUT /api/lots/:lot_id contract

- **Writable fields (allowlist):** Only these top-level fields from the request body are applied: `lotName`, `address`, `capacity`. Any other keys in the body (e.g. `zones`, `lot_id`, `ongoing_count`, `created_at`, `updated_at`) are **ignored** and do not overwrite stored data.
- **Immutable from this API:** `zones` (managed by ZoneController and occupancy logic), `lot_id` (identifier), `ongoing_count` (session logic only), and timestamps (`created_at`, `updated_at` — Mongoose updates `updated_at` on save).
- **Rationale:** Prevents cross-controller data wipe (e.g. a client sending `{ "zones": [] }` would no longer overwrite zone data). Aligns with ZoneController’s allowlist pattern.

### DELETE /api/lots/:lot_id contract (soft delete / archive)

- **Behavior:** Marks the lot as archived instead of removing it from the database by setting `status = 'archived'` and `archived_at` to the current timestamp. The embedded zones/slots remain stored in the same document for historical/analytics purposes.
- **Idempotency:** If the lot is already archived, the handler returns 200 with a message like `"Lot already archived"` and includes the current `status` and `archived_at`.
- **Downstream references:** Other collections that reference `lot_id` (e.g. `Session`, `Kiosk`, `Device.target.lot_id`, `SlotOccupancyHistory`) remain valid at the database level because the Lot document still exists; archived lots should be treated as read-only for new operations at the business-logic layer.

---

## Metadata

| Field | Value |
|-------|--------|
| **Date** | 2026-02-24 (updated refs to zone/slot creation) |
| **Depth** | 3 (controller → routes, model, pagination → env / mongoose) |
| **Files touched** | backend/controllers/LotController.js, backend/models/Lot.js, backend/lib/pagination.js, backend/routes/LotRoutes.js, backend/server.js (referenced) |

---

## Next Steps

- Consider documenting **ZoneController** and **zoneRoutes** as the natural continuation (sub-resources of a lot).
- Optional: align **updateLot** error status (400 vs 500) with other controllers and add a short comment in code.
- For deeper testing: add cases for sort allowlist bypass attempts and pagination limits (boundary and over-limit).
