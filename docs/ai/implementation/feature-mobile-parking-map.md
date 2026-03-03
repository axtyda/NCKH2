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
  - `GET /api/lots/:lot_id/zones/:zone_id/slots/:slot_id/occupancy`
- Prepare seed data with at least a few lots, zones, slots, and recent occupancy history.
- In the mobile app, configure API base URL and network client shared across features.

## Code Structure
**How is the code organized?**

- Backend:
  - Use existing `LotController`, `ZoneController`, and `OccupancyController` without major changes.
  - Optionally add small enhancements (query params, projections) if needed for mobile.
- Mobile:
  - `src/api/lots.ts` — functions to fetch lots and lot details.
  - `src/api/layout.ts` — functions to fetch zones/slots and occupancy status.
  - `src/screens/map/MapScreen.tsx` — lot list/map overview.
  - `src/screens/map/LotDetailScreen.tsx` — zone/slot layout with occupancy.
  - Shared UI components under `src/components/map/`.

## Implementation Notes
**Key technical details to remember:**

- **Availability computation**
  - For each slot, derive status from latest occupancy event.
  - For each lot or zone, derive an aggregate indicator (e.g. count of free vs total).

- **Network behavior**
  - Use a reusable data fetching hook or library (e.g. react-query) for caching and refetching.
  - Handle loading and error states clearly in the UI.

- **UI rendering**
  - For lots: render as cards or list items with name, address, and availability badge.
  - For zones/slots: render a grid or schematic layout that matches the backend’s zone/slot model as closely as practical on mobile.

## Integration Points
**How do pieces connect?**

- Mobile app calls lots/zones/occupancy endpoints via shared API client.
- Occupancy updates can be polled periodically or refreshed manually; future features may add websockets.
- The same lot and zone IDs are used across mobile and existing tools to keep behavior consistent.

## Error Handling
**How do we handle failures?**

- If lot list fails to load, show an error state with retry.
- If occupancy data fails, show the layout but mark statuses as unknown with a clear message.
- Log API errors with context (endpoint and parameters) for diagnostics during development.

## Performance Considerations
**How do we keep it fast?**

- Avoid fetching detailed occupancy data for all lots at once; fetch detail on demand when user opens a specific lot.
- Use pagination or lazy loading for lots if the dataset is large.
- Cache lot and layout data locally to reduce repeated network calls.

## Security Notes
**What security measures are in place?**

- Respect existing auth configuration for lot/layout endpoints (public vs protected).
- If endpoints are protected, ensure JWT is attached from the mobile auth feature.
- Do not expose any internal or sensitive metadata in responses beyond what’s needed for the mobile UI.

