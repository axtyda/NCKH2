# Knowledge: Zone Controller

## Overview

**Entry point:** `backend/controllers/ZoneController.js`  
**Purpose:** Express controller for **Zone** and **Slot** sub-resources under a Lot. It provides CRUD for zones (list, create, get, update, delete) and slot read/update within a zone. Zones and slots are embedded in the Lot document; this controller always loads the parent Lot and mutates its `zones` array (or nested `mapLayout.slots`).  
**Language:** Node.js (CommonJS)  
**High-level behavior:** Handlers receive `lot_id` (and optionally `zone_id`, `slot_id`) from route params, resolve the Lot via the Lot model, use `lotHelpers` to find zones/slots by stable or legacy IDs, then read or mutate the embedded structures and save the Lot. All zone/slot routes are under `/api/lots/:lot_id/zones` and are protected by `authenticate`.

---

## Implementation Details

### Exports (handlers)

| Handler                 | Method | Route (relative to `/api/lots/:lot_id/zones`) | Description |
|-------------------------|--------|------------------------------------------------|-------------|
| `getZones`              | GET    | `/`                                            | List all zones for the lot; normalizes `zone_id` via `effectiveZoneId`. |
| `createZone`            | POST   | `/`                                            | Append a new zone to `lot.zones` with optional mapLayout (layoutData, slots with span); validates layoutData/entry-exit/slot bounds/overlaps; auto-generates `zone_id` if missing and resolves `floor` via `resolveZoneFloor`. |
| `getZoneById`           | GET    | `/:zone_id`                                    | Get one zone by `zone_id` or `zoneID`; 404 if lot or zone not found. |
| `updateZone`            | PUT    | `/:zone_id`                                    | Update zone-level fields only (allowlist: zoneName, floor, totalSpace, gates). mapLayout is not updatable; use createZone, **PATCH layout**, or PATCH slot. |
| `updateZoneLayout`      | PATCH  | `/:zone_id/layout`                             | Full replacement of zone mapLayout (**admin only**: route uses `requireAdmin`). Body: `row`, `column`, `layoutData`, `slots`. Same validation as createZone; persists with `saveLotWithRetry`. Returns 200 with updated zone. |
| `deleteZone`            | DELETE | `/:zone_id`                                    | Remove zone from `lot.zones` by index, then save. |
| `getSlots`              | GET    | `/:zone_id/slots`                              | List slots in zone's `mapLayout.slots`; normalizes `slot_id` via `effectiveSlotId`. |
| `createSlotStandalone`  | POST   | `/:zone_id/slots`                              | Create a single slot in the zone (**admin only**: route uses `requireAdmin`). Body: `slotNumber` (required, max 64 chars), `position` (`{ x, y }` or `{ row, column }`), optional `slot_type`, `status`. Validates via `normalizeSlotPosition` and `canAddSlotToZone` (capacity + no duplicate grid position); persists with `saveLotWithRetry`. Returns 201 with created slot including `zone_id`. |
| `updateSlot`            | PATCH  | `/:zone_id/slots/:slot_id`                     | Update slot status, slot_type, or isOccupied; allowlisted values only. |

### Core logic and execution flow

- **getZones:** `Lot.findOne({ lot_id }).lean()` → 404 if no lot → map `lot.zones` with `effectiveZoneId(z)` → 200 + data.
- **createZone:**
  - Early validation:
    - If `body.floor` is present, coerce to `Number` and require a finite integer; otherwise return 400 with `"Invalid floor: must be an integer number"`.
    - If `body.floorIntent` is present, require it to be one of `"auto-next-upper"` or `"auto-next-lower"`; otherwise return 400 with an error listing allowed values.
  - Load lot (non-lean; need to save). Build `newZone` from body via `buildNewZone(lot, body)`:
    - `zone_id` from body or generated `ZONE-{index}-{timestamp36}`.
    - `floor` resolved via `resolveZoneFloor(lot, body)` (explicit floor, auto-next-upper, auto-next-lower, or default 1).
    - mapLayout: `row`, `column`, `layoutData`, `slots`; slots normalized with default `span: { rows: 1, cols: 2 }` if missing.
  - **Layout validation:** `validateLayoutData`; if layoutData non-empty, `validateEntryExit`; slot cells in bounds; `layoutDataConflictsWithSlots` and `slotsOverlap` must be false → 400 with reason on failure.
  - Push to `lot.zones` and persist via `saveLotWithRetry` (may retry on VersionError or return 409).
- **getZoneById:** Load lot lean → `getZoneFromLot(lot, zone_id)` → 404 if no zone → 200 + zone with effectiveZoneId.
- **updateZone:** Load lot (mutable). `findIndex` on `lot.zones` by zone_id or zoneID → 404 if not found. Allowlist update: `zoneName, floor, totalSpace, gates` only (mapLayout is not updatable; layout/slots set at createZone or via **PATCH layout** or PATCH slot). Set `lastUpdated`; save → 200 + updated zone.
- **updateZoneLayout:** Load lot (mutable). Find zone index → 404 if not found. Body: `row`, `column`, `layoutData`, `slots`. Call `normalizeAndValidateMapLayout(body)` (same rules as createZone) → 400 with reason on failure. Replace `zone.mapLayout` and `zone.lastUpdated`; `saveLotWithRetry` → 200 + updated zone or 409 on conflict. **Admin-only** (requireAdmin in zoneRoutes).
- **deleteZone:** Same index lookup → `lot.zones.splice(zIndex, 1)` → save → 200.
- **getSlots:** Load lot lean → get zone via `getZoneFromLot` → 404 if no zone → read `zone.mapLayout.slots`, map with `effectiveSlotId` → 200 + data.
- **createSlotStandalone:** Validate slotNumber (required, trim, length ≤ 64), position via `normalizeSlotPosition(body)` (returns `{ row, column }` or null), optional slot_type/status. Load lot (mutable). 404 if not found; if `lot.status === 'archived'` return 404 "Zone not found or lot is archived". Get zone via `getZoneFromLot`. Call `canAddSlotToZone(lot, zone, position)` (capacity + no duplicate position). Build newSlot, push to `zone.mapLayout.slots`, set zone lastUpdated. `saveLotWithRetry(lot, reapplyFn)`. 201 with `data: { ...newSlot, slot_id, zone_id }` or 409 on ConcurrentModificationError.
- **updateSlot:** Load lot (mutable). Find zone index, then slot index (match by slot_id, slotNumber, or slotID). Allowlist: status ∈ {available, unavailable, reserved}, slot_type ∈ SLOT_TYPES, isOccupied boolean. Set slot_id if missing via `effectiveSlotId`; lastUpdated on zone; save → 200 + updated slot. (Note: updateSlot uses atomic `Lot.updateOne` + arrayFilters; createSlotStandalone uses saveLotWithRetry.)

### Key patterns

- **Embedded model:** Zones and slots live inside the Lot document; no separate Zone/Slot collections. Every write path does `Lot.findOne` → mutate subdoc → `lot.save()`.
- **Dual IDs:** Zones can be identified by `zone_id` (string) or `zoneID` (ObjectId); slots by `slot_id`, `slotNumber`, or `slotID`. `lotHelpers.getZoneFromLot`, `getSlotFromZone`, `effectiveZoneId`, `effectiveSlotId` centralize this.
- **Route order in zoneRoutes:** More specific routes first: `/:zone_id/slots`, `/:zone_id/slots/:slot_id`, then `/:zone_id` so "slots" and "occupancy" are not parsed as zone_id.
- **Allowlists:** updateZone only allows specific keys; updateSlot only allows status, slot_type, isOccupied and validates against SLOT_TYPES / status enum.
- **SLOT_TYPES:** Local constant `["regular", "compact", "electric", "disabled", "VIP", "motorcycle"]` (must stay in sync with Lot model SlotSchema).

### Error handling

- Try/catch in every handler; 500 with `error.message` on unexpected errors. 404 for "Lot not found", "Zone not found", "Slot not found", "No slots in zone".
- No explicit validation of req.body shape beyond allowlist; invalid nested mapLayout could cause save errors (surfaced as 500).

### Security and performance

- **Auth:** Routes mounted as `app.use("/api/lots/:lot_id/zones", authenticate, zoneRoutes)` so all handlers require authentication. **POST `/:zone_id/slots`** (createSlotStandalone) and **PATCH `/:zone_id/layout`** (updateZoneLayout) use `requireAdmin` in zoneRoutes, so only admin users can create slots or update zone layout.
- **Concurrency:** Zone-level mutations (createZone, createSlotStandalone, updateZone, updateZoneLayout, deleteZone) use `saveLotWithRetry` (optimistic retry on VersionError; 409 on repeated conflict). updateSlot uses atomic `Lot.updateOne` + arrayFilters. High contention on the same lot can still yield 409 for zone/slot creation (acceptable for admin workflows).
- **Document size:** Entire Lot (with all zones/slots) is loaded and saved on every zone/slot mutation; large lots may be slow.

---

## Dependencies

### Incoming (what ZoneController uses)

| Dependency | Type | Usage |
|------------|------|--------|
| `../models/Lot` | Internal | Mongoose model; zones/slots are embedded (ZoneSchema, MapLayoutSchema, SlotSchema). Used for findOne, in-place edits, save. |
| `../lib/lotHelpers` | Internal | `getZoneFromLot`, `getSlotFromZone`, `effectiveZoneId`, `effectiveSlotId`; `normalizeSlotPosition`, `canAddSlotToZone` for standalone slot creation; `getSlotCells`, `getLayoutDataCells`, `validateLayoutData`, `validateEntryExit`, `layoutDataConflictsWithSlots`, `slotsOverlap` for layout/slot validation (createZone and updateZoneLayout). |
| `../lib/lotConcurrency` | Internal | `saveLotWithRetry(lot, reapplyFn)` and `ConcurrentModificationError` used by createZone, createSlotStandalone, updateZone, deleteZone. `slotArrayFilters(zone_id, slot_id)` for atomic updateSlot. |

### lotHelpers (depth 2)

- **getZoneFromLot:** Finds zone by `zone_id` or `zoneID.toString()`.
- **getSlotFromZone:** Finds slot by `slot_id`, `slotNumber`, or `slotID.toString()`.
- **effectiveZoneId / effectiveSlotId:** Return zone_id/slot_id string for API (prefer zone_id/slot_id, fallback to zoneID/slotID/slotNumber).
- **normalizeSlotPosition(body):** Maps request `position` (`{ x, y }` or `{ row, column }`) to `{ row, column }` for slot schema; returns null if invalid.
- **canAddSlotToZone(lot, zone, position):** Returns `{ ok: true }` or `{ ok: false, reason }`; enforces total slots in lot &lt; lot.capacity and no duplicate (row, column) in the zone.
- lotHelpers itself requires `../models/Lot` (for `resolveLotZoneSlot`, `resolveLotZone`, etc.; ZoneController does not call those directly).

### Outgoing (who uses ZoneController)

| Consumer | Usage |
|----------|--------|
| `backend/routes/zoneRoutes.js` | Mounts getZones, createZone, getZoneById, updateZone, **updateZoneLayout** (PATCH `/:zone_id/layout` with `requireAdmin`), deleteZone, getSlots, **createSlotStandalone** (POST `/:zone_id/slots` with `requireAdmin`), updateSlot; also mounts `occupancyRoutes` at `/:zone_id/slots/:slot_id/occupancy`. |
| `backend/server.js` | `app.use("/api/lots/:lot_id/zones", authenticate, zoneRoutes)` so full path is e.g. `/api/lots/:lot_id/zones`, `/api/lots/:lot_id/zones/:zone_id/slots`. |

### Related (same domain, not direct imports)

- **OccupancyController:** Handles GET/POST for slot occupancy history; mounted under zoneRoutes at `/:zone_id/slots/:slot_id/occupancy`. Updates slot status/isOccupied and lastUpdated on the same Lot document.
- **GuidanceController / KioskController:** Read lot.zones and zone.mapLayout.slots for available slots and wayfinding; do not use ZoneController.
- **Lot model:** ZoneSchema, MapLayoutSchema, SlotSchema define the embedded structure used by this controller.

---

## Visual Diagrams

### Request flow (high level)

```mermaid
flowchart LR
  Client -->|HTTP| server
  server -->|authenticate| zoneRoutes
  zoneRoutes --> ZoneController
  zoneRoutes -->|occupancy| OccupancyController
  ZoneController --> Lot
  ZoneController --> lotHelpers
  Lot --> MongoDB
```

### ZoneController → dependencies (depth 2)

```mermaid
flowchart TD
  ZC[ZoneController]
  Lot[models/Lot]
  LH[lib/lotHelpers]
  ZC --> Lot
  ZC --> LH
  LH --> Lot2[models/Lot]
```

### Zone/slot resolution and write path (e.g. updateSlot)

```mermaid
sequenceDiagram
  participant R as zoneRoutes
  participant C as ZoneController
  participant LH as lotHelpers
  participant L as Lot model
  R->>C: PATCH .../zones/:zone_id/slots/:slot_id
  C->>L: findOne({ lot_id })
  L-->>C: lot
  C->>C: findIndex zones by zone_id/zoneID
  C->>C: findIndex slots by slot_id/slotNumber/slotID
  C->>C: allowlist update status, slot_type, isOccupied
  C->>LH: effectiveSlotId(slot)
  C->>L: lot.save()
  L-->>C: saved
  C-->>R: 200 + slot data
```

### Zone routes layout (mergeParams)

```mermaid
flowchart TB
  subgraph zoneRoutes["/api/lots/:lot_id/zones"]
    GET["GET /"] --> getZones
    POST["POST /"] --> createZone
    GET_slots["GET /:zone_id/slots"] --> getSlots
    POST_slot["POST /:zone_id/slots (requireAdmin)"] --> createSlotStandalone
    PATCH_slot["PATCH /:zone_id/slots/:slot_id"] --> updateSlot
    occupancy["/:zone_id/slots/:slot_id/occupancy"] --> occupancyRoutes
    GET_z["GET /:zone_id"] --> getZoneById
    PUT_z["PUT /:zone_id"] --> updateZone
    PATCH_layout["PATCH /:zone_id/layout (requireAdmin)"] --> updateZoneLayout
    DEL_z["DELETE /:zone_id"] --> deleteZone
  end
```

---

## Additional Insights

- **Route order:** Zone routes declare `/:zone_id/slots` and `/:zone_id/slots/:slot_id` before `/:zone_id` so that the literal path segments "slots" and "occupancy" are not matched as zone_id. Order in zoneRoutes is intentional.
- **createZone slots:** Incoming slots are normalized (status, isOccupied, slot_type, position defaults) but not validated against SlotSchema strictly; invalid shapes may surface on save.
- **updateZone allowlist:** Only zoneName, floor, totalSpace, gates. mapLayout is intentionally excluded; layout/slots are set at createZone or via **PATCH `/:zone_id/layout`** (updateZoneLayout) or PATCH slot / OccupancyController.
- **SLOT_TYPES duplication:** Defined in both ZoneController and Lot.js; consider exporting from Lot or a shared constant to avoid drift.
- **Occupancy sub-routes:** OccupancyController also finds zone/slot by index and mutates the same Lot; same concurrency considerations apply.

---

## Metadata

| Field | Value |
|-------|--------|
| **Date** | 2026-02-28 (layoutData, slot span, updateZoneLayout) |
| **Depth** | 3 (controller → Lot, lotHelpers, lotConcurrency → Lot) |
| **Files touched** | backend/controllers/ZoneController.js, backend/routes/zoneRoutes.js, backend/lib/lotHelpers.js, backend/lib/lotConcurrency.js, backend/models/Lot.js, backend/middleware/auth.js (requireAdmin), backend/routes/occupancyRoutes.js (referenced), backend/server.js (referenced) |

---

## Next Steps

- Document **OccupancyController** and **occupancyRoutes** (same Lot embedding, slot-level occupancy history).
- Consider extracting **SLOT_TYPES** (and status enum) to a shared module used by Lot model and ZoneController.
- Optional: add request validation (e.g. body schema for createZone/updateZone/updateSlot) to return 400 before touching the DB.
- For large lots: consider partial updates or separate Zone/Slot collections if document size becomes an issue.
