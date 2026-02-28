---
phase: requirements
title: Requirements & Problem Understanding - Layout Road Placement
description: Define grid cell types (road, wall, etc.), slot span (2 cells), entry/exit positions, and zone layout editing
---

# Requirements & Problem Understanding — Layout Road Placement

## Problem Statement
**What problem are we solving?**

- The zone map layout currently only stores **slots** (parking spaces) with single-cell positions. There is no way to represent **roads**, **walls**, **obstacles**, or other non-slot cells on the grid.
- Slots in real parking lots **span 2 grid cells** (e.g., car length); the current model treats each slot as 1 cell.
- The system has no **entry/exit grid positions** per zone—only named gates without coordinates—so wayfinding cannot anchor routes to actual entry/exit cells.
- The `layoutData` field in `MapLayoutSchema` exists but is unstructured, undocumented, and always empty.
- **Zone layout/size editing** has no dedicated API: `PUT /api/lots/:lot_id/zones/:zone_id` (updateZone) allowlist excludes `mapLayout`; layout changes require zone delete + recreate.

**Who is affected?**
- **Admins** who configure parking layouts and need to reflect geometry, slot spans, roads, walls, and entry/exit.
- **Drivers and kiosk users** who follow route guidance that should avoid walls and use roads.
- **Frontend** layout editors that render slots, roads, walls, and entry/exit differently.

**Current situation**
- Slots have `position: { row, column }` (1 cell); no span.
- `layoutData` is passed through but never interpreted.
- updateZone allowlist: `zoneName`, `floor`, `totalSpace`, `gates` only—no mapLayout.
- Gates have `gateType: "entry"|"exit"` but no grid position.

## Goals & Objectives
**What do we want to achieve?**

- **Primary goals**
  - Define **grid cell types** in layoutData: `road`, `wall`, and extensible (e.g., `walkway`, `obstacle`, `empty`). Roads and walls each occupy **1 grid cell**.
  - Make **slots occupy 2 grid cells** (`position` + `span: { rows, cols }`); validation ensures both cells are free.
  - Store **entry and exit positions** per zone: one entry and one exit, each a **4-cell square (2×2)**; as layoutData with optional span.
  - Support **zone layout editing** (size changes, layoutData updates) via a dedicated API since updateZone does not allow mapLayout.
- **Secondary goals**
  - Keep backward compatibility where possible; migration path for existing single-cell slots.
  - Enable future wayfinding to use roads, avoid walls, and route from entry to slot to exit.
- **Non-goals (out of scope)**
  - Full pathfinding algorithm (separate feature).
  - Drag-and-drop UI (backend/API first).

## User Stories & Use Cases
**How will users interact with the solution?**

- As an **admin**, I want to **place roads and walls** when creating or editing a zone so that the layout reflects drive aisles and barriers.
- As an **admin**, I want **slots to span 2 cells** so that the map accurately represents parking space size.
- As an **admin**, I want to **set one entry and one exit (each 2×2) per zone** so that wayfinding knows where vehicles enter and leave.
- As an **admin**, I want to **edit zone layout** (size, layoutData, slots) without deleting and recreating the zone.
- As a **frontend developer**, I want to **read layoutData and slot span** so that I can render roads, walls, slots (2 cells), and entry/exit correctly.

**Key workflows**
- Create zone with layoutData (road, wall), slots with span (2 cells), entry/exit pair.
- Update zone layout via `PATCH /api/lots/:lot_id/zones/:zone_id/layout` to change grid size, layoutData, or slot positions/spans.
- Retrieve zone data and interpret cell types and slot span for rendering.

**Edge cases**
- layoutData cells (road, wall) overlapping slot cells (slot spans 2)—invalid.
- Slot span extending outside grid bounds—invalid.
- Missing entry or exit (one per zone required).
- Empty or omitted layoutData (backward compatible).
- Existing zones with single-cell slots (migration: treat as span 1 or default span 2).

## Success Criteria
**How will we know when we're done?**

- `layoutData` has a **documented structure** with cell types: `road`, `wall`, `entry`, `exit`, and extensible others.
- **Slots** support span (2 cells); validation prevents overlap with layoutData and other slots.
- **Entry/exit** stored per zone: exactly one entry and one exit, each a 2×2 (4-cell) square.
- Zone creation **accepts and validates** layoutData, slot span, and entry/exit.
- **Zone layout update API** `PATCH /api/lots/:lot_id/zones/:zone_id/layout` allows size/layoutData/slot changes.
- Documentation describes schema, validation rules, and zone editing API.

## Constraints & Assumptions
**What limitations do we need to work within?**

- **Technical constraints**
  - Reuse `MapLayoutSchema` and `layoutData` where possible; extend SlotSchema for span.
  - Integrate with ZoneController; extend or add endpoints for layout editing.
- **Business constraints**
  - Only **admins** can configure layout.
  - A grid cell is **either** a slot cell, layoutData cell (road/wall/entry/exit), or empty—no overlap.
  - One entry and one exit per zone.
- **Assumptions**
  - **Coordinate convention:** **1-based** — row/col in [1, rows] and [1, cols]. Document and enforce.
  - Backward compatibility: existing single-cell slots may default to span 2 (same cell twice) or require migration.

## Questions & Open Items
**What do we still need to clarify?**

None. The following have been **resolved** (see design and implementation docs):

| Decision | Resolution |
|----------|------------|
| **Slot span representation** | `position` + `span: { rows, cols }` — default `{ rows: 1, cols: 2 }` (horizontal 2 cells). |
| **Entry/exit storage** | In layoutData as `type: "entry"` or `"exit"` with `span: { rows: 2, cols: 2 }` (2×2 square; anchor at top-left). |
| **Zone layout update** | New `PATCH /api/lots/:lot_id/zones/:zone_id/layout` — full mapLayout replacement. |
| **Coordinate convention** | **1-based** — row/col in [1, rows] and [1, cols]. |

