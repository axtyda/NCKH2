---
phase: implementation
title: Implementation Guide - Layout Road Placement
description: Technical implementation notes for layoutData (road, wall, entry/exit), slot span, and zone layout editing
---

# Implementation Guide — Layout Road Placement

## Related knowledge docs

- **`knowledge-lot-zone-slots.md`** — MapLayout, layoutData, slot span, entry/exit, validation.
- **`knowledge-zone-controller.md`** — createZone, **updateZoneLayout** (PATCH layout), body shapes.
- **`knowledge-backend.md`** — Routes; new PATCH layout under zoneRoutes.

## Current Zone Editing API (reference)

- **`PUT /api/lots/:lot_id/zones/:zone_id`** — updateZone allowlist: `zoneName`, `floor`, `totalSpace`, `gates` only. **mapLayout excluded.**
- **New:** `PATCH /api/lots/:lot_id/zones/:zone_id/layout` — full mapLayout replacement.

## Code Structure
**How is the code organized?**

- `backend/models/Lot.js` — SlotSchema: add optional `span: { rows, cols }`.
- `backend/lib/lotHelpers.js` — validateLayoutData, validateEntryExit, getLayoutDataCells, getSlotCells, layoutDataConflictsWithSlots, slotsOverlap.
- `backend/controllers/ZoneController.js` — buildNewZone (layoutData, slot span, entry/exit); **updateZoneLayout** (new).
- `backend/routes/zoneRoutes.js` — Add `PATCH /:zone_id/layout` with requireAdmin.

## Implementation Notes
**Key technical details to remember:**

### layoutData schema

```javascript
// Each item
{ row: number, column: number, type: "road" | "wall" | "entry" | "exit" | ..., span?: { rows?, cols? } }
```

- **1 cell:** road, wall (no span or span 1×1).
- **4 cells (2×2):** entry, exit — `span: { rows: 2, cols: 2 }`; anchor at (row, column).
- **getLayoutDataCells(item)** — returns all cells: 1 for road/wall, 4 for entry/exit.

### Slot span

```javascript
// Slot (extended)
{
  position: { row, column },
  span: { rows: 1, cols: 2 }  // optional; default if missing
}
```

- Default: `{ rows: 1, cols: 2 }` (horizontal, 2 cells). Also allow `{ rows: 2, cols: 1 }`.
- `getSlotCells(slot)` → `[{row,col}, {row,col+1}]` or `[{row,col}, {row+1,col}]`.

### Validation flow

1. **validateLayoutData(layoutData, rows, cols)**
   - If !Array or empty → valid only if no entry/exit required elsewhere.
   - Each item: row, column, type; type in enum; optional span (entry/exit require span 2×2); all cells within bounds.
   - Return `{ ok, reason }`.

2. **validateEntryExit(layoutData)**
   - Count `type === "entry"` and `type === "exit"`.
   - Require exactly 1 of each; each must have `span: { rows: 2, cols: 2 }`. Return `{ ok, reason }`.

3. **getLayoutDataCells(item)** — returns all cells: 1 for road/wall, 4 for entry/exit (2×2).

4. **getSlotCells(slot)** — returns array of { row, col } for slot cells (2).

5. **layoutDataConflictsWithSlots(layoutData, slots)**
   - For each layoutData item, get all cells via getLayoutDataCells; check overlap with any slot cells. Return true if overlap.

6. **slotsOverlap(slots)** — any two slots share a cell? Return true if overlap.

### buildNewZone changes

- Normalize layoutData; validate layoutData; validateEntryExit.
- Normalize slots with default span; getSlotCells for each; validate no slot vs layoutData overlap, no slot vs slot overlap.
- Store mapLayout.

### updateZoneLayout (PATCH layout)

- Load lot; find zone; replace `zone.mapLayout` with validated body (row, column, layoutData, slots).
- Reuse same validation as buildNewZone.
- saveLotWithRetry.

### Coordinate convention

- 1-based: row/col in [1, rows] and [1, cols]. Document and enforce.

## Integration Points
**How do pieces connect?**

- createZone and PATCH layout → validation → Lot.zones[].mapLayout.
- GET zone returns full mapLayout.
- GuidanceController/KioskController can use layoutData and slot span for wayfinding (future).

## Error Handling
**How do we handle failures?**

- 400: Invalid layoutData (structure, type, bounds).
- 400: Missing or duplicate entry/exit.
- 400: layoutData overlaps slot cells.
- 400: Slots overlap each other.
- 400: Slot span out of bounds.
- Include `message` with reason.

## Security Notes
**What security measures are in place?**

- Admin-only for createZone (zones) and PATCH layout.
- Validate and sanitize layoutData and slots (bounds, enums).
