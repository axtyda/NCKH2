---
phase: implementation
title: Implementation Guide
description: Technical implementation notes, patterns, and code guidelines
---

# Implementation Guide — Mobile Parking Map

## Development Setup
**How do we get started?**

- Ensure backend is running and exposes:
  - `GET /api/lots`
  - `GET /api/lots/:lot_id`
  - `GET /api/lots/:lot_id/zones`
- Prepare seed data with at least a few lots, zones, slots, and recent occupancy history (so `Lot.zones[].mapLayout.slots` have realistic `isOccupied`/`status` state).
- In the mobile app, configure API base URL in `mobile-app/app.json` (`expo.extra.apiBaseUrl`) and use the shared `authorizedFetch` client from `api/auth.ts`.

## Code Structure
**How is the code organized?**

- Backend:
  - Use existing `LotController`, `ZoneController`, `OccupancyController`, and `GuidanceController` without major changes.
  - Occupancy updates from sensors/devices go through `occupancyService`, which updates both `SlotOccupancyHistory` and the embedded slot fields on `Lot` (`isOccupied`, `status`).
- Mobile:
  - `mobile-app/api/auth.ts` — auth client and `authorizedFetch` with token refresh.
  - `mobile-app/api/parking.ts` — functions and types for lots, zones, and layout-based availability.
  - `mobile-app/app/(tabs)/explore.tsx` — Parking Map screen (lot overview + lot detail layout).
  - Shared UI components under `mobile-app/components/*` (themed text/view, icons, etc.).

## Implementation Notes
**Key technical details to remember:**

- **Availability computation**
  - Slot status for the map comes from embedded fields on `Lot.zones[].mapLayout.slots` (`isOccupied`, `status`, `reserved_until`), not from calling the occupancy history endpoint directly.
  - In `api/parking.ts`, `isSlotAvailable` mirrors the backend `slotAvailability` rules (available if not occupied and not currently reserved).
  - For each zone, `computeZoneAvailability` derives `totalSlots` and `availableSlots`. `groupZonesByFloor` aggregates these per floor.
  - For each lot card, `ParkingMapScreen` aggregates `totalSlots`/`availableSlots` across all zones/floors **when layout is loaded** and:
    - Shows `<available>/<total> slots free` in the card.
    - Passes a **slot-based occupied ratio** into `getLotAvailabilityLabel` for the badge, falling back to session-based ratio (`ongoing_count/capacity`) only when slot data is not yet available.

- **Session vs slot counts**
  - Lot `capacity` and `ongoing_count` (active sessions) are still available and used as a **fallback** when no layout data has been loaded for a lot.
  - The Parking Map UI is **slot-centric for drivers** (they see how many slots are free), while session counts are primarily useful for admin/operator tooling.

- **Network behavior**
  - The Explore tab fetches:
    - `GET /api/lots?status=active&limit=50` once on load (with pull-to-refresh).
    - `GET /api/lots/:lot_id/zones` on demand when a specific lot is selected (with pull-to-refresh on the layout list).
  - No per-slot occupancy history requests are made from mobile; the app relies on the embedded slot state kept in sync by the backend.

- **UI rendering**
  - Lots: rendered as horizontal cards with name, address, an availability badge (“Empty”, “Many free”, “Filling up”, “Almost full”, “Full”), and a text summary showing **slot-based free/total** when known (otherwise session-based `ongoing_count/capacity`).
  - Zones/floors: rendered in the detail view as sections per floor, with zone cards showing `<available>/<total> free` and a compact schematic `SlotGrid` based on `mapLayout.row/column` and slot positions.
  - Small hint text clarifies that **availability and map reflect slot/sensor status and may differ from the number of cars in the lot**.

## Integration Points
**How do pieces connect?**

- Mobile app calls lot and zone endpoints via `authorizedFetch` in `api/auth.ts` and the helpers in `api/parking.ts`.
- Occupancy updates flow:
  - Sensors/kiosks report to `/api/lots/:lot_id/zones/:zone_id/slots/:slot_id/occupancy` → `occupancyService.reportOccupancy`.
  - Backend writes a new `SlotOccupancyHistory` record and updates the embedded slot on `Lot`, which the mobile app reads via `GET /api/lots/:lot_id/zones`.
- Lot and zone IDs are shared across mobile and existing guidance/kiosk tools, so layout and availability stay consistent.

## Error Handling
**How do we handle failures?**

- If the lot list fails to load, the Explore tab shows an error state with a retry affordance (pull-to-refresh).
- If lot zones/layout fail to load and no cached data is present, the detail view shows an error; if cached data exists, it is shown with a “data may be stale” indicator.
- API errors are surfaced as simple messages in the UI; deeper diagnostics go through the existing backend logging.

## Performance & Offline
**How do we keep it fast and resilient?**

- The app avoids fetching detailed layout for all lots at once; it only fetches zones for the **selected** lot.
- `api/parking.ts` uses `expo-secure-store` to cache:
  - The latest lot list.
  - Per-lot zones/floors/slots layouts.
- `ParkingMapScreen`:
  - Loads cached data first (for fast initial render and offline support).
  - Then refreshes from the network, updating both state and cache.
  - Uses a named stale threshold (`STALE_MS`, currently 5 minutes) to append “Data may be stale” when last-updated exceeds that duration.

## Security Notes
**What security measures are in place?**

- All lot and zone endpoints used here respect existing backend auth:
  - Mobile attaches the JWT from the auth feature via `authorizedFetch`.
  - `/api/lots` and `/api/lots/:lot_id/zones` remain protected as configured on the server.
- No additional sensitive fields are exposed on mobile beyond what is already present in the backend lot/zone models.

