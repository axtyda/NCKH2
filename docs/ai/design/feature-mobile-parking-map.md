---
phase: design
title: System Design & Architecture
description: Define the technical architecture, components, and data models
---

# System Design & Architecture — Mobile Parking Map

## Architecture Overview
**What is the high-level system structure?**

- React Native mobile client fetches lot, zone, slot, and occupancy data from the existing Express backend over HTTPS.
- Backend exposes lot and layout data via `/api/lots` and `/api/lots/:lot_id/zones`, and slot-level occupancy via occupancy history endpoints.

```mermaid
graph TD
  MobileApp["React Native App"] -->|HTTPS| LotsAPI["/api/lots"]
  MobileApp --> ZonesAPI["/api/lots/:lot_id/zones"]
  MobileApp --> OccupancyAPI["/api/lots/:lot_id/zones/:zone_id/slots/:slot_id/occupancy"]
  LotsAPI --> LotModel["Lot Model (MongoDB)"]
  ZonesAPI --> ZoneSlotModel["Zone/Slot Data (Lot layout)"]
  OccupancyAPI --> OccupancyHistory["SlotOccupancyHistory"]
```

- **Key responsibilities**
  - Mobile app: display list/map of lots, lot details, and visual layout of zones/slots with simplified occupancy.
  - Backend: serve authoritative lot/layout/occupancy data using existing controllers and services.

## Data Models
**What data do we need to manage?**

- **Lot summary (for list/map view)**
  - `lot_id` (string)
  - `name` (string)
  - `address` (string)
  - Optional: `location` (lat/lng) if available
  - Optional: `total_slots`, `free_slots` (aggregated across all zones/floors for that lot).
  - Derived: high-level availability indicator (e.g. `"many_free"`, `"almost_full"`, `"full"`), preferably computed on the **backend** from aggregated occupancy, with a fallback client-side computation from slot data if needed.

- **Zone and slot layout (for lot detail)**
  - `zone_id`, `zone_name`
  - Optional: `floor` (string/number) to indicate which floor the zone belongs to in a multi-floor lot (reusing existing layout metadata where possible).
  - Slots per zone:
    - `slot_id`
    - `label` (e.g. A1, A2)
    - Layout metadata (e.g. row/column indices, orientation, or other spatial hints) reused from existing lot layout schema and extended to support multi-floor grouping where applicable.

- **Occupancy status**
  - Derived from latest `SlotOccupancyHistory` record per slot:
    - `status`: e.g. `"occupied"` | `"free"` (or backend-specific enum mapped to these).
    - `detected_at`: timestamp of last occupancy change.
  - Optionally aggregated at:
    - **Zone/floor level**: counts of total vs free slots per floor or zone.
    - **Lot level**: counts and availability label used for the lot list and overview.

## API Design
**How do components communicate?**

- **Existing endpoints used by mobile**
  - `GET /api/lots`
    - Returns paginated list of lots and their basic metadata; may be extended (without breaking existing clients) to include aggregated availability fields (`total_slots`, `free_slots`, `availability_label`) when available.
  - `GET /api/lots/:lot_id`
    - Returns detailed lot information (capacity, ongoing_count, etc.).
  - `GET /api/lots/:lot_id/zones`
    - Returns zones and associated slots (layout) for the lot, including optional `floor` metadata for multi-floor lots.
  - `GET /api/lots/:lot_id/zones/:zone_id/slots/:slot_id/occupancy`
    - Returns occupancy history for a slot; mobile uses the most recent entry to infer current status.

- **Potential small enhancement (optional)**
  - Add query params to occupancy history for mobile-friendly latest status:
    - `GET .../occupancy?limit=1` to retrieve only the latest record per slot.
  - Consider a bulk or summarized occupancy endpoint to avoid excessive per-slot calls for large lots, e.g.:
    - `GET /api/lots/:lot_id/occupancy-summary` → aggregated counts and availability label per lot/zone/floor.
  - If bulk/summary endpoints are not available initially, the mobile client will:
    - Fetch layout + per-slot occupancy using existing endpoints.
    - Compute per-lot and per-floor availability summaries on-device, caching results and respecting refresh intervals to avoid overloading the backend.

## Component Breakdown
**What are the major building blocks?**

- **Backend**
  - `LotController` + `LotRoutes` (existing) for lot list/detail.
  - `ZoneController` + `zoneRoutes` (existing) for zones and slots.
  - `OccupancyController` + `occupancyRoutes` (existing) for occupancy history.

- **Mobile**
  - API client layer:
    - `getLots()`, `getLot(lotId)`, `getLotZones(lotId)`, and `getSlotOccupancy(lotId, zoneId, slotId, opts)`.
  - Screens:
    - `MapScreen` / `LotListScreen` for lot overview.
    - `LotDetailScreen` for layout + slot status, including a floor selector for multi-floor lots (e.g. tabs or dropdown) when `floor` metadata is present.
  - UI components:
    - `LotCard`, `ZoneSection`, `SlotCell` with visual occupancy status indicators.

### Offline data & caching strategy (mobile)

- Cache:
  - Latest successful **lot list** (including high-level availability) and **lot detail** (zones/floors/slots layout + last-known occupancy status) in device-local persistent storage.
  - Timestamps for when each lot’s data was last refreshed, so the UI can show “last updated” and decide when data is stale.
- Behavior:
  - When offline, show cached data with explicit stale indicators and disable/soften actions that require live refresh.
  - When back online, refresh in the background or via manual pull-to-refresh, updating both the in-memory view and cached copy.

## Design Decisions
**Why did we choose this approach?**

- Reuse existing APIs and models to minimize backend changes and ensure consistency across web/operator tools and mobile.
- Start with a schematic lot layout (zones/slots) instead of GPS-level precision to align with current backend layout modeling.
- Use simple polling or manual refresh for occupancy data initially, leaving room for WebSocket-based updates in a later feature.

## Non-Functional Requirements
**How should the system perform?**

- **Performance**
  - Lot list and lot detail calls should respond within typical backend latency; data volumes should be modest (few KB per lot).
  - Mobile should avoid excessive polling; refresh intervals or manual refresh must balance freshness with load.
- **Scalability**
  - Design for the possibility of many lots and slots without overwhelming the client UI (pagination, lazy loading).
  - Multi-floor lots with many floors should remain navigable (e.g. floor selector patterns that don’t render every floor layout at once).
- **Security**
  - If lot data is considered public, endpoints may be accessible with or without auth as per existing backend configuration; if not, enforce JWT and roles as required.
- **Reliability**
  - Mobile app should degrade gracefully when occupancy data is unavailable (e.g. show layout but mark status as unknown).
  - Offline behavior should respect a configurable stale-data threshold, beyond which the UI clearly communicates reduced freshness while still allowing the user to see the last-known layout.

