---
phase: requirements
title: Requirements & Problem Understanding
description: Clarify the problem space, gather requirements, and define success criteria
---

# Requirements & Problem Understanding — Mobile Parking Map

## Problem Statement
**What problem are we solving?**

- Drivers currently have no mobile view of parking lot availability and layout; they must rely on physical signage or kiosk/operator guidance.
- The existing backend already models lots, zones, slots (potentially across multiple floors), and occupancy, but this information is not exposed in a user-friendly mobile experience.
- Without a parking map in the app, users cannot quickly decide where to park, check if a lot is likely full, or understand the layout before arriving.

## Goals & Objectives
**What do we want to achieve?**

- Provide a mobile map/list view of all parking lots with key information (name, address, basic availability).
- Allow users to view detailed lot layout (zones, floors, and slots) and see which slots are free/occupied, based on backend occupancy data.
- Integrate with the existing backend (`/api/lots`, `/api/lots/:lot_id`, `/api/lots/:lot_id/zones`, occupancy history) without breaking current operator/kiosk flows.
- Deliver a responsive, easy-to-understand UI that works well on typical phone screens and follows the project’s design system.

### Non-goals (explicitly out of scope for v1)

- Supporting parking reservation, booking, or payment flows in the mobile app.
- Providing turn-by-turn navigation or deep integration with external map/navigation apps (beyond basic “open in maps” if trivially available).
- Allowing operators to modify lot/zones/slots configuration from the mobile app.
- Implementing new backend data models for lots/zones/slots solely for this feature (we will reuse existing structures).

## User Stories & Use Cases
**How will users interact with the solution?**

- As a driver, I want to **see a list or map of lots** so I can choose where to park.
- As a driver, I want to **tap a lot to see its layout and status** (zones, floors, and slots, with free/occupied indication) so I can understand real-time or near-real-time occupancy.
- As a driver, I want to **see high-level availability** (e.g. “Many free”, “Almost full”) without inspecting each slot when I’m in a hurry.
- As a driver, I want the map to **continue showing the last known state when offline** with a clear indication that data may be stale.
- As an operator/admin, I want the app to **consume existing APIs** rather than introduce new ones for basic lot/slot viewing where possible.
 - As a driver using a multi-floor lot, I want to **switch between floors or focus on a specific floor** so I can quickly find availability on the level I care about.

### Key workflows and scenarios

- Open app → see a list/map of all visible lots, including name, address, and high-level availability.
- Select a lot → see zones, floors (where applicable), and slots, with clear free/occupied indicators and last-updated timestamp.
- In a multi-floor lot, select or switch floors (e.g. via tabs, dropdown, or floor selector) to view the layout and availability for a single floor at a time, or an overview across floors where feasible.
- Pull-to-refresh or periodic auto-refresh → availability data is updated without blocking the UI.
- Go offline (or lose connectivity) → last-known data is still visible, clearly marked as stale; actions that require live data (manual refresh) fail gracefully.

### Edge cases to consider

- No lots are returned by the backend (empty state): the app should show a clear, friendly message and retry option.
- Backend errors, timeouts, or partial failures when loading lots or zones/slots.
- Lots/zones/slots that are flagged as internal or restricted should not appear for public mobile users, or should be clearly marked as restricted if business requires visibility.
- Layout data is incomplete or inconsistent (e.g. zones defined but no slots, or missing coordinates/ordering metadata).
- Very high occupancy (near or at 100%) where some lots may appear “full” while others still have scattered availability.
- Lots with many floors (e.g. high-rise garages) where showing all floors at once would overwhelm the UI; we may need pagination, grouping, or a compact floor selector.

## Success Criteria
**How will we know when we're done?**

- Mobile app can fetch and display a list of lots from the backend, including essential metadata (name, address, coordinates if available).
- Tapping a lot shows its zones and slots with an indication of free vs occupied status leveraging existing occupancy data.
- The app clearly indicates when data was last updated and handles offline cases gracefully (stale but visible layout).
- Backend endpoints used by the app (`/api/lots`, `/api/lots/:lot_id`, `/api/lots/:lot_id/zones`, occupancy history) are stable and documented for mobile usage.
- On a typical mobile network, the lots list and a lot’s detail view load within an acceptable target (e.g. ≤ 2–3 seconds for initial load under normal conditions).
- Availability data used for “near real-time” display is no more than a configurable threshold old (e.g. last update within N seconds/minutes in steady state).
- Error rates for lot and layout loading stay within agreed thresholds (e.g. < X% of requests failing over a rolling window in normal operation).

## Constraints & Assumptions
**What limitations do we need to work within?**

- Backend is Node.js/Express with MongoDB, and must reuse existing models and routes for lots, zones, slots, and occupancy.
- Real-time updates via WebSocket or MQTT are already available for internal systems; mobile may initially rely on polling or periodic refresh instead of persistent sockets.
- Map-like visualization in the app will be based on backend layout data (zones/slots) rather than precise GPS coordinates for individual slots.
- Initial version focuses on viewing availability; reservation or navigation/routing is out of scope for this feature.
- Mobile app is expected to run on typical modern smartphones with variable network quality (3G/4G/5G/Wi‑Fi); design should avoid heavy data transfers or overly frequent polling.
- Any visibility rules for restricted or staff-only lots/zones will be driven by backend flags or configuration (mobile will not hard-code visibility lists).

## Questions & Open Items
**What do we still need to clarify?**

- Do we need a true geospatial map (with GPS coordinates) or is a schematic layout (zones/slots grid) sufficient for v1?
- What refresh interval is acceptable for the mobile app to approximate “real-time” without overloading the backend?
- How should we aggregate slot occupancy into a simple “availability status” label per lot (e.g. thresholds for “low/medium/high occupancy”)?
- Are there any lots or zones that should be hidden from public mobile users (e.g. staff-only areas)?
- For offline behavior, what is the maximum age of cached data we still consider acceptable before we show stronger warnings or disable some interactions?
- Should availability labels and thresholds be computed purely on the backend, or is there any need for client-side overrides or experimentation?

