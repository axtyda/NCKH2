## Overview

**Entry point:** `backend/controllers/ZoneController.js` (with supporting context from `LotController.js` and `models/Lot.js`)  
**Purpose:** This document explains how **slots** inside a parking **lot → zone → mapLayout** are created, read, and updated, and how this flow is split between controllers.  
**Language/stack:** Node.js (Express), Mongoose, embedded subdocuments in a single `Lot` document.  
**High-level behavior:** Slots are not a top-level collection. They live inside `Lot.zones[*].mapLayout.slots[*]` and are managed primarily through `ZoneController` (zone/slot CRUD) and secondarily through occupancy logic. `LotController` owns only lot-level fields and should not modify slots directly.

---

## Implementation Details

### Data model (Lot → Zone → Slot)

- **Lot** (`backend/models/Lot.js`)
  - `lot_id` (string, stable external identifier)
  - `zones: [ZoneSchema]`
  - `status: 'active' | 'archived'` and `archived_at` (soft delete)
- **Zone** (embedded in `Lot.zones`)
  - `zoneID` (ObjectId, auto), `zone_id` (string, stable external id)
  - `zoneName`, `floor`, `totalSpace`
  - `mapLayout: MapLayoutSchema`
  - `gates: [GateSchema]`
  - `lastUpdated: Date`
- **MapLayout**
  - `row`, `column` — grid dimensions (rows × columns)
  - `layoutData` — array of layout cell items (see layoutData schema below)
  - `slots: [SlotSchema]`
- **Slot**
  - `slotID` (ObjectId, auto), `slot_id` (string, stable external id)
  - `slotNumber: string`
  - `slot_type: "regular" | "compact" | "electric" | "disabled" | "VIP" | "motorcycle"`
  - `status: "available" | "unavailable" | "reserved"`
  - `isOccupied: boolean`
  - `position: { row: number, column: number }`
  - `span?: { rows?: number, cols?: number }` — optional; default `{ rows: 1, cols: 2 }` (horizontal 2-cell). Slots occupy 2 grid cells.

Slots are always reached through a specific `lot_id` and `zone_id` (and then `slot_id`).

---

### layoutData schema

Each item in `mapLayout.layoutData` represents one or more grid cells:

```javascript
// layoutData item shape
{
  row: number;      // 1-based
  column: number;   // 1-based
  type: "road" | "wall" | "entry" | "exit" | "walkway" | "obstacle" | "empty";  // extensible
  span?: { rows?: number; cols?: number };  // optional; default 1×1 for road/wall
}
```

- **1 cell:** `road`, `wall` — each occupy 1 grid cell (no span, or `span: { rows: 1, cols: 1 }`).
- **4 cells (2×2):** `entry`, `exit` — each occupy a 2×2 square; use `span: { rows: 2, cols: 2 }`. The `(row, column)` is the top-left anchor. Exactly one entry and one exit per zone.
- **Extensible types:** `walkway`, `obstacle`, `empty` are allowed for future use.
- **Uniqueness:** No cell may be used by more than one layoutData item; no overlap with slot cells.

**Cell resolution:** Helper `getLayoutDataCells(item)` (in lotHelpers) returns the set of grid cells for an item: 1 cell for road/wall, 4 cells for entry/exit (2×2).

---

### Coordinate convention

Coordinates are **1-based**:
- `row` ∈ [1, mapLayout.row]
- `column` ∈ [1, mapLayout.column]

All validation (layoutData bounds, slot span, entry/exit placement) enforces this convention.

---

### Slot creation flow

Slots can be created in two ways:

1. **When a zone is created** (initial slots in the zone).
2. **Standalone:** add a single slot to an existing zone via `POST /api/lots/:lot_id/zones/:zone_id/slots` (admin only).

#### Create zone with optional initial slots

- **Handler:** `createZone` in `ZoneController`
- **Route:** `POST /api/lots/:lot_id/zones`
- **Body shape (relevant parts):**
  - `zoneName`, `floor`, `totalSpace?`
  - `mapLayout?` or `dimensions` + `layoutData` (rows/cols)
  - `mapLayout.layoutData?` — array of layout items (road, wall, entry, exit, etc.); when non-empty, exactly one entry and one exit (each 2×2) required.
  - `mapLayout.slots?: Slot[]` — optional initial slots; each may include `span?: { rows?, cols? }` (default `{ rows: 1, cols: 2 }`).

Core logic:

- Load the lot by `lot_id`. 404 if not found.
- Call `buildNewZone(lot, body)`:
  - Resolve `layout` from `body.mapLayout` or default using `dimensions`.
  - Normalize `layout.slots` (if provided):
    - Fill defaults:
      - `status` → `"available"` if falsy
      - `isOccupied` → boolean (`true` only if explicitly true)
      - `slot_type` → `"regular"` if falsy, restricted by `SLOT_TYPES`
      - `position` → `{ row: 0, column: 0 }` if missing
      - `span` → `{ rows: 1, cols: 2 }` if missing
    - Preserve any provided `slotNumber`, `position`, and `span`.
  - **Validation (before push):** `validateLayoutData`, and if layoutData non-empty then `validateEntryExit`; slot cells in bounds; `layoutDataConflictsWithSlots` and `slotsOverlap` must be false. On failure → 400 with reason.
  - Compute `zone_id`:
    - Use `body.zone_id` if given, else generate `ZONE-{zones.length + 1}-{Date.now().toString(36)}`.
  - Set `totalSpace` to `body.totalSpace` or `slots.length`.
  - Initialize `gates` and `lastUpdated`.
- Push the new zone into `lot.zones`.
- Persist with **optimistic concurrency** via `saveLotWithRetry(lot, reapplyFn)`:
  - On `VersionError`, reload the lot and re-run `buildNewZone` on the fresh document, then push again and save.
  - On repeated conflict, return 409.
- Respond 201 with `data: newZone`.

#### Standalone slot creation (admin only)

- **Handler:** `createSlotStandalone` in `ZoneController`
- **Route:** `POST /api/lots/:lot_id/zones/:zone_id/slots` (protected by `authenticate` + `requireAdmin` in zoneRoutes)
- **Body:**
  - `slotNumber` (required, string, max 64 chars after trim)
  - `position` (required): `{ x, y }` or `{ row, column }` (integers; grid coordinates)
  - `slot_type?` (optional): one of `SLOT_TYPES`
  - `status?` (optional): `"available" | "unavailable" | "reserved"`

Core logic:

- Validate slotNumber (required, trimmed, length ≤ 64). Validate position via `normalizeSlotPosition(body)` (accepts `{ x, y }` or `{ row, column }`; maps to `{ row, column }`). Validate slot_type and status if present. Return 400 on validation failure.
- Load lot by `lot_id` (mutable). 404 if not found. If `lot.status === 'archived'`, return 404 with message `"Zone not found or lot is archived"`.
- Resolve zone via `getZoneFromLot(lot, zone_id)`. 404 if not found.
- Call `canAddSlotToZone(lot, zone, position)` (in lotHelpers): enforces total slots in lot &lt; `lot.capacity` and no duplicate `(row, column)` in the zone. Return 400 with reason if check fails.
- Build `newSlot` (slotNumber, slot_type, status, isOccupied: false, position, slot_id generated). Push to `zone.mapLayout.slots` (finding zone index on lot), set zone `lastUpdated`.
- Persist with `saveLotWithRetry(lot, reapplyFn)` so the same slot is pushed on retry. On `ConcurrentModificationError`, return 409.
- Respond 201 with `{ message: "Slot created", data: { ...newSlot, slot_id, zone_id } }`.

---

### Slot read flow

#### List all slots in a zone

- **Handler:** `getSlots` in `ZoneController`
- **Route:** `GET /api/lots/:lot_id/zones/:zone_id/slots`

Execution:

- `Lot.findOne({ lot_id }).lean()` → 404 if not found.
- `getZoneFromLot(lot, zone_id)`:
  - Supports both `zone_id` and legacy `zoneID` (ObjectId) via helper.
- Extract slots: `zone.mapLayout.slots || []`.
- Normalize for response:
  - Attach `slot_id: effectiveSlotId(s)` for each slot.
  - Default `slot_type` to `"regular"` if missing.
- Return 200 with `{ message: "Slots retrieved", data: [slots...] }`.

#### Read a single slot

There is no dedicated `GET /slots/:slot_id` endpoint.  
Callers either:

- Use `GET /zones/:zone_id/slots` and filter client-side, or
- Use other helpers (e.g., in occupancy logic) that call `getSlotFromZone(zone, slot_id)` on the server.

---

### Slot update flow (ZoneController)

#### Update slot metadata / status

- **Handler:** `updateSlot` in `ZoneController`
- **Route:** `PATCH /api/lots/:lot_id/zones/:zone_id/slots/:slot_id`
- **Body fields:**
  - `status?` — `"available" | "unavailable" | "reserved"`
  - `slot_type?` — one of `SLOT_TYPES`
  - `isOccupied?` — boolean

Execution:

1. **Resolve context (read phase)**
   - `Lot.findOne({ lot_id }).lean()`.
   - `getZoneFromLot(lot, zone_id)` → 404 if missing.
   - `getSlotFromZone(zone, slot_id)` → 404 if missing.
2. **Build atomic update (`$set`)**
   - Always set `zones.$[z].lastUpdated` to now.
   - If `status` provided and in allowed enum → set `zones.$[z].mapLayout.slots.$[s].status`.
   - If `slot_type` provided and in `SLOT_TYPES` → set `zones.$[z].mapLayout.slots.$[s].slot_type`.
   - If `isOccupied` is boolean → set `zones.$[z].mapLayout.slots.$[s].isOccupied`.
   - Compute `effectiveId = effectiveSlotId(slot) || slot_id` and ensure API-stable id:
     - `$set["zones.$[z].mapLayout.slots.$[s].slot_id"] = effectiveId`.
3. **Apply atomic update**
   - `Lot.updateOne({ lot_id }, { $set }, { arrayFilters: slotArrayFilters(zone_id, slot_id) })`.
   - `slotArrayFilters` builds filters for:
     - The zone (`z`) matching requested `zone_id` or legacy `zoneID`.
     - The slot (`s`) matching requested `slot_id` or legacy `slotID`.
4. **Interpret result**
   - `matchedCount === 0` → 404 "Lot not found" (defensive; also covers zone mismatch in filters).
   - `modifiedCount === 0`:
     - Treat as successful no-op and respond 200 with merged view:
       - Base on original `slot` plus any requested `status`, `slot_type`, `isOccupied`, and `effectiveId`.
   - `modifiedCount > 0`:
     - Fetch the updated lot, resolve updated zone/slot, and respond 200 with the updated slot (ensuring `slot_id` via `effectiveSlotId`).

**Key points:**

- The update is a **single atomic MongoDB operation** on the embedded slot, avoiding a multi-step read-modify-save on the whole `Lot`.
- ID normalization ensures that once a slot is updated, it always has a stable `slot_id` string for future calls.

---

### Zone updates that affect slots

- **Handler:** `updateZone`
- **Route:** `PUT /api/lots/:lot_id/zones/:zone_id`
- **Allowlist:** Only `["zoneName", "floor", "totalSpace", "gates"]` are writable.
- **Important:** `mapLayout` is **not** in the allowlist. That protects slots from being accidentally wiped or replaced through a bulk zone update; slot structure/positioning is controlled either at **creation time**, via **PATCH layout** (see below), or through specialized PATCH handlers (slot or occupancy).

Zone lifecycle operations (create/update/delete) are persisted through `saveLotWithRetry` to deal with concurrent writes on the same `Lot` document.

---

### Zone layout update (PATCH layout)

- **Handler:** `updateZoneLayout` in `ZoneController`
- **Route:** `PATCH /api/lots/:lot_id/zones/:zone_id/layout` (admin-only: route uses `requireAdmin` in zoneRoutes)
- **Body:** Full replacement of mapLayout:
  - `row`, `column` — grid dimensions (1-based)
  - `layoutData` — array of layout items (road, wall, entry, exit, etc.); when non-empty, exactly one entry and one exit (each 2×2) required
  - `slots` — full replacement; each slot may include `span` (default `{ rows: 1, cols: 2 }`)
- **Validation:** Same as createZone: `normalizeAndValidateMapLayout(body)` runs `validateLayoutData`, `validateEntryExit` (if layoutData non-empty), slot bounds, `layoutDataConflictsWithSlots`, `slotsOverlap`. On failure → 400 with reason.
- **Persistence:** Replace `zone.mapLayout` and `zone.lastUpdated`; persist with `saveLotWithRetry`. 409 on concurrent modification.
- **Response:** 200 with `"Zone layout updated"` and the updated zone (including full mapLayout).

---

### LotController’s role relative to slots

- **LotController** (create/get/update/delete lot) operates on **top-level lot fields**:
  - `createLot` can seed `zones` if the client sends them in `req.body`, but normal flows create zones via `ZoneController`.
  - `updateLot` has an explicit allowlist: `["lotName", "address", "capacity"]`.
  - It **cannot** update `zones`, `mapLayout`, `slots`, or `ongoing_count`.
  - `deleteLot` is a **soft delete**: sets `status = 'archived'`; zones/slots remain for history and analytics.
- This separation ensures slot/zone integrity: lot-level changes don’t implicitly rewrite embedded structures managed by `ZoneController` and occupancy logic.

---

## Dependencies

### Direct dependencies (ZoneController)

- `../models/Lot`
  - Defines the full `Lot`/`Zone`/`Slot` schema and enums for `slot_type` and `status`.
- `../lib/lotHelpers`
  - `getZoneFromLot(lot, zone_id)` — resolves a zone by either stable `zone_id` or legacy `zoneID`.
  - `getSlotFromZone(zone, slot_id)` — resolves a slot by either `slot_id` or legacy `slotID`.
  - `effectiveZoneId(zone)` / `effectiveSlotId(slot)` — compute stable IDs used in API responses.
  - `normalizeSlotPosition(body)` — maps request `position` (`{ x, y }` or `{ row, column }`) to `{ row, column }` for the slot schema; returns null if invalid.
  - `canAddSlotToZone(lot, zone, position)` — returns `{ ok: true }` or `{ ok: false, reason }`; enforces lot capacity (total slots in lot &lt; lot.capacity) and no duplicate grid position in the zone.
  - `getLayoutDataCells(item)` — returns array of `{ row, col }` for a layoutData item: 1 cell for road/wall, 4 cells for entry/exit (2×2).
  - `getSlotCells(slot)` — returns array of `{ row, col }` for a slot’s grid cells. Default span `{ rows: 1, cols: 2 }` yields 2 horizontal cells.
  - `validateLayoutData(layoutData, rows, cols)` — structure, type enum, bounds (1-based); entry/exit require span 2×2. Returns `{ ok, reason }`.
  - `validateEntryExit(layoutData)` — exactly one entry, one exit; each must have span 2×2. Returns `{ ok, reason }`.
  - `layoutDataConflictsWithSlots(layoutData, slots)` — returns true if any layoutData cell overlaps any slot cell.
  - `slotsOverlap(slots)` — returns true if any two slots share a grid cell.
- `../lib/lotConcurrency`
  - `saveLotWithRetry(lot, reapplyMutationFn)` — optimistic concurrency helper for zone-level and slot-creation mutations (create zone, create slot standalone, update/delete zone).
  - `ConcurrentModificationError` — used to signal repeated version conflicts (409).
  - `slotArrayFilters(zone_id, slot_id)` — builds MongoDB arrayFilters for atomic slot updates.

### Related controllers

- `LotController`
  - Creates, lists, updates, and archives lots; does not directly touch slots in normal flows.
- `OccupancyController`
  - Updates occupancy-related fields (`status`, `isOccupied`) and writes occupancy history.
  - Uses atomic `Lot.updateOne` + `arrayFilters` similar to `updateSlot`, focusing on runtime occupancy rather than slot configuration.

---

## Visual Diagrams

### High-level resource relationship

```mermaid
flowchart TD
  Lot[Lot (document)]
  Zone[Zone (embedded)]
  MapLayout[MapLayout (embedded)]
  Slot[Slot (embedded)]

  Lot --> Zone
  Zone --> MapLayout
  MapLayout --> Slot
```

### API flow: create zone with slots

```mermaid
sequenceDiagram
  participant C as Client
  participant R as /api/lots/:lot_id/zones
  participant ZC as ZoneController.createZone
  participant L as Lot model

  C->>R: POST /lots/{lot_id}/zones + mapLayout.slots[]
  R->>ZC: Express route call
  ZC->>L: findOne({ lot_id })
  L-->>ZC: lot or null
  alt lot not found
    ZC-->>C: 404 Lot not found
  else lot found
    ZC->>ZC: buildNewZone(lot, body) (normalize slots)
    ZC->>L: saveLotWithRetry(lot, reapplyFn)
    L-->>ZC: saved lot or VersionError/ConcurrentModificationError
    alt success
      ZC-->>C: 201 Zone created (+slots)
    else conflict
      ZC-->>C: 409 Concurrent modification
    end
  end
```

### API flow: create slot standalone (admin)

```mermaid
sequenceDiagram
  participant C as Client
  participant R as POST .../zones/:zone_id/slots
  participant ZC as ZoneController.createSlotStandalone
  participant LH as lotHelpers
  participant L as Lot model

  C->>R: POST + { slotNumber, position: {x,y} }
  R->>ZC: requireAdmin then handler
  ZC->>ZC: validate slotNumber, position, slot_type, status
  alt validation fail
    ZC-->>C: 400
  end
  ZC->>L: findOne({ lot_id })
  L-->>ZC: lot or null
  alt lot not found or archived
    ZC-->>C: 404
  end
  ZC->>LH: getZoneFromLot(lot, zone_id)
  LH-->>ZC: zone or null
  alt zone not found
    ZC-->>C: 404
  end
  ZC->>LH: canAddSlotToZone(lot, zone, position)
  LH-->>ZC: { ok } or { ok, reason }
  alt !ok
    ZC-->>C: 400 reason
  end
  ZC->>ZC: build newSlot, push to zone.mapLayout.slots
  ZC->>L: saveLotWithRetry(lot, reapplyFn)
  L-->>ZC: saved or 409
  alt 409
    ZC-->>C: 409 Concurrent modification
  else success
    ZC-->>C: 201 Slot created (data includes zone_id)
  end
```

### API flow: update slot

```mermaid
sequenceDiagram
  participant C as Client
  participant R as /api/lots/:lot_id/zones/:zone_id/slots/:slot_id
  participant ZC as ZoneController.updateSlot
  participant L as Lot model

  C->>R: PATCH /lots/{lot}/zones/{zone}/slots/{slot} { status?, slot_type?, isOccupied? }
  R->>ZC: Express route call
  ZC->>L: findOne({ lot_id }).lean()
  L-->>ZC: lot
  ZC->>ZC: getZoneFromLot, getSlotFromZone
  alt zone/slot missing
    ZC-->>C: 404 Zone/Slot not found
  else found
    ZC->>L: updateOne({ lot_id }, { $set }, { arrayFilters })
    L-->>ZC: result (matchedCount, modifiedCount)
    alt matchedCount == 0
      ZC-->>C: 404 Lot not found
    else modifiedCount == 0
      ZC-->>C: 200 Slot updated (no-op/normalized)
    else modifiedCount > 0
      ZC->>L: findOne({ lot_id }).lean()
      L-->>ZC: updated lot
      ZC-->>C: 200 Slot updated (fresh data)
    end
  end
```

---

## Additional Insights

- **Stable identifiers:** Helpers like `effectiveZoneId` and `effectiveSlotId` ensure that both old (`zoneID`, `slotID`) and new (`zone_id`, `slot_id`) schemas are supported, easing migrations while keeping the API stable.
- **Concurrency:** Slot and zone operations that modify the same `Lot` document use either:
  - `saveLotWithRetry` with version-based retry for **zone-level** changes, or
  - atomic `updateOne` with `arrayFilters` for **slot-level** changes.
  This reduces lost updates when multiple actors change the same lot concurrently.
- **Layout vs. runtime state:** `mapLayout.slots` mixes configuration (position, slotNumber, slot_type) with runtime status (`status`, `isOccupied`). Occupancy-specific updates should go through occupancy/slot APIs and not via full `mapLayout` replacement.
- **Guardrails:** `updateZone` and `updateLot` both use explicit allowlists to avoid accidental overwrites of embedded zone/slot data from generic update calls.

---

## Metadata

| Field | Value |
|-------|--------|
| **Date** | 2026-02-28 (layoutData, slot span, PATCH layout, validation) |
| **Depth** | 3 (ZoneController → Lot model / helpers / concurrency → MongoDB + consumers) |
| **Files touched** | backend/controllers/ZoneController.js, backend/controllers/LotController.js, backend/models/Lot.js, backend/lib/lotHelpers.js, backend/lib/lotConcurrency.js, backend/routes/zoneRoutes.js (requireAdmin for POST slots) |

---

## Next Steps

- Consider introducing a dedicated **“create slot”** endpoint (or admin tools) if you need to add slots after initial zone creation instead of recreating the whole zone.
- If you want stricter separation of configuration vs runtime occupancy, consider splitting slot configuration from state, or adding validation that prevents configuration fields from being changed in pure occupancy calls.
- Add integration tests that cover:
  - Creating zones with slots and then reading them via `GET /zones/:zone_id/slots`.
  - Updating slots via `PATCH` including `status`, `slot_type`, and `isOccupied`.
  - **Standalone slot creation** via `POST /api/lots/:lot_id/zones/:zone_id/slots` (admin), including capacity and grid-conflict errors.
  - Concurrency scenarios where zone updates and slot updates overlap on the same lot.

