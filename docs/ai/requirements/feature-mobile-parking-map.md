---
phase: requirements
title: Requirements & Problem Understanding
description: Clarify the problem space, gather requirements, and define success criteria
---

# Requirements & Problem Understanding — Mobile Parking Map

## Problem Statement
**What problem are we solving?**

- Drivers currently have no mobile view of parking lot availability and layout; they must rely on physical signage or kiosk/operator guidance.
- The existing backend already models lots, zones, slots, and occupancy, but this information is not exposed in a user-friendly mobile experience.
- Without a parking map in the app, users cannot quickly decide where to park, check if a lot is likely full, or understand the layout before arriving.

## Goals & Objectives
**What do we want to achieve?**

- Provide a mobile map/list view of all parking lots with key information (name, address, basic availability).
- Allow users to view detailed lot layout (zones and slots) and see which slots are free/occupied, based on backend occupancy data.
- Integrate with the existing backend (`/api/lots`, `/api/lots/:lot_id/zones`, occupancy history) without breaking current operator/kiosk flows.
- Deliver a responsive, easy-to-understand UI that works well on typical phone screens and follows the project’s design system.

## User Stories & Use Cases
**How will users interact with the solution?**

- As a driver, I want to **see a list or map of lots** so I can choose where to park.
- As a driver, I want to **tap a lot to see its layout and status** (zones and slots, with free/occupied indication) so I can understand real-time or near-real-time occupancy.
- As a driver, I want to **see high-level availability** (e.g. “Many free”, “Almost full”) without inspecting each slot when I’m in a hurry.
- As a driver, I want the map to **continue showing the last known state when offline** with a clear indication that data may be stale.
- As an operator/admin, I want the app to **consume existing APIs** rather than introduce new ones for basic lot/slot viewing where possible.

## Success Criteria
**How will we know when we're done?**

- Mobile app can fetch and display a list of lots from the backend, including essential metadata (name, address, coordinates if available).
- Tapping a lot shows its zones and slots with an indication of free vs occupied status leveraging existing occupancy data.
- The app clearly indicates when data was last updated and handles offline cases gracefully (stale but visible layout).
- Backend endpoints used by the app (`/api/lots`, `/api/lots/:lot_id`, `/api/lots/:lot_id/zones`, occupancy history) are stable and documented for mobile usage.

## Constraints & Assumptions
**What limitations do we need to work within?**

- Backend is Node.js/Express with MongoDB, and must reuse existing models and routes for lots, zones, slots, and occupancy.
- Real-time updates via WebSocket or MQTT are already available for internal systems; mobile may initially rely on polling or periodic refresh instead of persistent sockets.
- Map-like visualization in the app will be based on backend layout data (zones/slots) rather than precise GPS coordinates for individual slots.
- Initial version focuses on viewing availability; reservation or navigation/routing is out of scope for this feature.

## Questions & Open Items
**What do we still need to clarify?**

- Do we need a true geospatial map (with GPS coordinates) or is a schematic layout (zones/slots grid) sufficient for v1?
- What refresh interval is acceptable for the mobile app to approximate “real-time” without overloading the backend?
- How should we aggregate slot occupancy into a simple “availability status” label per lot (e.g. thresholds for “low/medium/high occupancy”)?
- Are there any lots or zones that should be hidden from public mobile users (e.g. staff-only areas)?

