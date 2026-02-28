---
phase: design
title: System Design & Architecture - Layout Road Placement
description: Define data model, API, and components for layout cells (road, wall, etc.), slot span (2 cells), entry/exit, and zone layout editing
---

# System Design & Architecture — Layout Road Placement

## Architecture Overview
**What is the high-level system structure?**

```mermaid
graph TD
  AdminUI[Admin UI / Layout Editor] -->|HTTPS / JSON| API[Backend API]
  API --> Auth[Auth Middleware]
  API --> ZoneController[Zone Controller]
  ZoneController --> LotHelpers[Lot Helpers]
  ZoneController --> Lot[(Lot Model)]
  Lot --> MongoDB[(MongoDB)]

  Client[Wayfinding / Kiosk] -.->|Read layoutData + slots| API
```

- **Admin UI**: Sends mapLayout (layoutData, slots with span, entry/exit) when creating or updating zones.
- **ZoneController**: Validates layoutData, slot span, entry/exit; orchestrates create and **layout update**.
- **lotHelpers**: `validateLayoutData`, `layoutDataConflictsWithSlots`, `getSlotCells` (slot → 2 cells), `getLayoutDataCells` (layoutData item → 1 or 4 cells), `validateEntryExit`.

## Current Zone Editing API

**`PUT /api/lots/:lot_id/zones/:zone_id` (updateZone):**
- **Allowlist:** `zoneName`, `floor`, `totalSpace`, `gates` only.
- **mapLayout is NOT updatable** — no size changes, no layoutData, no slots.
- Layout changes today require zone delete + recreate.

**Design decision:** Add **`PATCH /api/lots/:lot_id/zones/:zone_id/layout`** for zone layout editing (mapLayout, size, layoutData, slots). Keeps updateZone narrow; layout updates are explicit and validated.

## Data Models
**What data do we need to manage?**

### LayoutData cell structure

Each item in `mapLayout.layoutData` represents a **1-cell** grid element:

```typescript
// layoutData item shape
{
  row: number;
  column: number;
  type: "road" | "wall" | "entry" | "exit" | "walkway" | "obstacle" | "empty";  // extensible
  span?: { rows?: number; cols?: number };  // optional; default 1×1 for road/wall
}
```

- **1 cell:** road, wall occupy 1 grid cell (no span or span 1×1).
- **4 cells (2×2):** entry, exit each occupy a 2×2 square; use `span: { rows: 2, cols: 2 }`; `(row, column)` = top-left anchor.
- **Uniqueness:** No overlap between layoutData cell sets; no overlap with slot cells. Entry/exit 2×2 each occupy 4 cells; `getLayoutDataCells(item)` returns all cells for an item (1 for road/wall, 4 for entry/exit).
- **Entry/exit:** Exactly **one** `type: "entry"` and **one** `type: "exit"` per zone; each is a **2×2 square** (`span: { rows: 2, cols: 2 }`); anchor at `(row, column)`.
- **Extensible:** `walkway`, `obstacle`, `empty` allowed for future use.
- **Coordinate convention:** **1-based** — row/col in [1, rows] and [1, cols]. Document and enforce in validation.

### Slot span (2 grid cells)

Slots occupy **2 consecutive grid cells** (e.g., car length). Extend SlotSchema:

```typescript
// Slot (extended)
{
  slotNumber: string;
  position: { row: number; column: number };  // primary cell (anchor)
  span?: { rows?: number; cols?: number };    // default: { rows: 1, cols: 2 } — horizontal 2-cell
  // ... existing: slot_type, status, isOccupied
}
```

- **Default span:** `{ rows: 1, cols: 2 }` (horizontal, 2 cells). Optional `{ rows: 2, cols: 1 }` for vertical.
- **Computed cells:** Slot at (r, c) with `span: { rows: 1, cols: 2 }` uses cells `(r,c)` and `(r,c+1)`.
- **Validation:** Both cells within grid bounds; neither cell in layoutData or another slot.

### MapLayoutSchema (extended semantics)

```javascript
{
  row: Number,
  column: Number,
  layoutData: [
    { row, column, type: "road" | "wall" | "entry" | "exit" | ..., span?: { rows?, cols? } }
  ],
  slots: [SlotSchema]  // Slot has position + optional span
}
```

### Relationships

- **Zone** → **MapLayout** → **layoutData[]** (1-cell: road, wall, entry, exit) and **slots[]** (2-cell slots).
- Each grid cell is used by **at most one** of: slot (1 of its 2 cells), layoutData item, or empty.
- One entry + one exit per zone, stored in layoutData.

## API Design
**How do components communicate?**

### Zone creation (createZone) — extended

**Endpoint:** `POST /api/lots/:lot_id/zones`

**Request body (extended):**
```json
{
  "zoneName": "Zone A",
  "floor": 1,
  "totalSpace": 20,
  "mapLayout": {
    "row": 6,
    "column": 8,
    "layoutData": [
      { "row": 1, "column": 4, "type": "road" },
      { "row": 2, "column": 4, "type": "road" },
      { "row": 1, "column": 1, "type": "entry", "span": { "rows": 2, "cols": 2 } },
      { "row": 5, "column": 7, "type": "exit", "span": { "rows": 2, "cols": 2 } }
    ],
    "slots": [
      { "slotNumber": "A-1", "position": { "row": 1, "column": 2 }, "span": { "rows": 1, "cols": 2 }, "slot_type": "regular" },
      { "slotNumber": "A-2", "position": { "row": 1, "column": 5 }, "span": { "rows": 1, "cols": 2 }, "slot_type": "regular" }
    ]
  }
}
```

- **layoutData:** road, wall 1 cell each; entry, exit 4 cells each (2×2). Exactly one entry, one exit.
- **Slots:** `position` + `span` (default `{ rows: 1, cols: 2 }`); span must be 2 cells total.
- **Validation:** layoutData vs slot cells (no overlap); entry/exit count; slot span within bounds.

### Zone layout update (NEW)

**Endpoint:** `PATCH /api/lots/:lot_id/zones/:zone_id/layout`

**Request body:**
```json
{
  "row": 8,
  "column": 10,
  "layoutData": [ /* full replacement */ ],
  "slots": [ /* full replacement; must include span */ ]
}
```

- Replaces entire mapLayout (row, column, layoutData, slots). Same validation as createZone.
- Admin-only. Use `saveLotWithRetry` for concurrency.
- Enables size changes and layout edits without zone delete.

**Alternative:** Extend updateZone allowlist with `mapLayout` and add safeguards (e.g., require `replaceLayout: true`). Rejected for v1: dedicated PATCH layout is clearer.

### Response

- Zone GET/create/update returns full `mapLayout` including layoutData and slots with span.
- Clients interpret cell types and slot span for rendering.

### Authentication

- createZone and PATCH layout: admin-only (same as createSlotStandalone).

### Error responses

- **400 Bad Request:** Invalid layoutData (structure, type, bounds); missing or duplicate entry/exit; layoutData overlaps slot cells; slots overlap each other; slot span out of bounds.
- **404 Not Found:** Lot or zone not found.
- **409 Conflict:** Concurrent modification (after retry).
- Include `message` with reason for client display.

### Technology stack

- **Node.js / Express:** Reuse existing backend.
- **Mongoose / MongoDB:** Lot document with embedded zones, mapLayout, layoutData, slots.
- **No new dependencies:** Validation implemented in lotHelpers and ZoneController.

## Component Breakdown
**What are the major building blocks?**

### Backend

- **ZoneController.buildNewZone**: Accept layoutData, slots with span; validate; store.
- **ZoneController.updateZoneLayout** (NEW): Handler for PATCH layout; validate; replace mapLayout.
- **lotHelpers**:
  - `validateLayoutData(layoutData, rows, cols)` — structure, type enum, bounds, entry/exit count.
  - `getSlotCells(slot)` — returns `[{row,col}, {row,col+1}]` (horizontal) or `[{row,col}, {row+1,col}]` (vertical) for slot’s 2 cells.
  - `layoutDataConflictsWithSlots(layoutData, slots)` — overlap with slot cells.
  - `slotsOverlap(slots)` — any two slots share a cell?
  - `validateEntryExit(layoutData)` — exactly one entry, one exit.
- **Lot model**: SlotSchema extended with optional `span`; layoutData remains Array.

### Frontend (future)

- Layout editor: place roads, walls, slots (2 cells), entry, exit.
- Renderer: different visuals for road, wall, slot (2 cells), entry, exit.

## Design Decisions
**Why did we choose this approach?**

- **layoutData cell types:** road, wall, entry, exit from start; extensible for walkway, obstacle.
- **Entry/exit in layoutData (2×2 each):** One entry + one exit; each spans 4 cells; anchor at top-left.
- **Slot span:** `position` + `span`; default 2 cols (horizontal). Supports both orientations.
- **Dedicated PATCH layout:** Clear separation from updateZone; explicit layout replacement with validation.

**Alternatives considered**

- **Entry/exit as zone-level fields:** Simpler but duplicates grid semantics. Chosen: layoutData for consistency.
- **Slot as two separate "half" records:** Rejected; slot is one logical entity spanning 2 cells.

## Non-Functional Requirements
**How should the system perform?**

- **Performance:** Validation O(n×m) for layoutData vs slots; O(s²) for slot overlap; acceptable for typical zone sizes.
- **Security:** Admin-only; validate bounds, enums, entry/exit count.
- **Backward compatibility:** Slots without `span` default to `{ rows: 1, cols: 2 }`; existing single-cell slots may need migration or legacy handling (treat as 1 cell if no span).
