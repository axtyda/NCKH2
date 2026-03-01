---
phase: requirements
title: Requirements & Problem Understanding - Guidance Improvements
description: Add tests, atomic slot assignment, and alignment with Kiosk to close gaps in the parking guidance/wayfinding system
---

# Requirements & Problem Understanding — Guidance Improvements

## Problem Statement
**What problem are we solving?**

- The **Guidance** system (`/api/guidance`) has **no automated tests**, making changes risky and regression-prone.
- **assign-slot** is **non-atomic**: two concurrent kiosks can receive the same slot because the endpoint only returns a suggested slot and does not reserve it. The actual "claim" happens later when a session is created.
- **entry_gate_id** is accepted but **not used**—the comment says "nearest to gate if we had coordinates." Slot assignment does not factor in proximity to the driver's entry point.
- **Inconsistency with KioskController**: Kiosk and Guidance both expose "available slots" with slightly different behavior (floor filter, null status handling). Logic is duplicated.

**Who is affected?**
- **Kiosk users** and **drivers** who receive slot assignments—risk of double-assignment or suboptimal slot (far from entry).
- **Operators** troubleshooting guidance failures without test coverage.
- **Developers** maintaining overlapping logic across Guidance and Kiosk.

**Current situation**
- Guidance reads Lot embedded slots (correct source of truth via occupancyService).
- assign-slot uses load balancing by zone but no reservation.
- route returns text directions only—no layoutData-based pathfinding.

## Goals & Objectives
**What do we want to achieve?**

- **Primary goals**
  - Add **integration tests** for all Guidance endpoints (available-slots, assign-slot, route).
  - Make **assign-slot atomic** (reserve slot before return) to prevent race conditions; use short-lived reservation (TTL) that releases the slot if unused.
  - **Align available-slots logic** between Guidance and Kiosk (shared helper or consistent behavior).
- **Secondary goals**
  - Use **entry_gate_id** for nearest-slot selection when gate/slot coordinates are available (deferred if layoutData entry positions do not exist).
  - Document and resolve status handling (undefined/null vs "available").
- **Non-goals (out of scope)**
  - Full pathfinding using layoutData (separate feature).
  - UI changes for frontend.

## User Stories & Use Cases
**How will users interact with the solution?**

- As a **kiosk user**, I want to receive a slot assignment that **cannot be given to another driver** so that I do not arrive at an occupied spot.
- As a **driver entering at a specific gate**, I want to receive a slot **closest to my entry point** so that I minimize driving distance.
- As a **developer**, I want **automated tests** for Guidance so that I can change it safely.
- As a **kiosk or signage client**, I want **consistent available-slots behavior** whether I call Guidance or Kiosk so that I get the same data.

**Key workflows**
- Kiosk calls assign-slot → receives reserved slot → creates session (advisory; session does not require zone_id/slot_id in V1) → driver parks; occupancy reports occupied.
- Two kiosks calling assign-slot concurrently → each gets a different slot (no overlap).
- Client calls available-slots with zone_id, floor, slot_type → results match Kiosk's available-slots when filtered identically (same slot set; response shape may differ).

**Edge cases**
- assign-slot when no slots available → returns 200 with `assigned: null` (current).
- Reservation expiry: if session is never created, slot must return to available (TTL releases it).
- Occupancy precedence: occupancy reports (occupied/vacant) override slot status; a reserved slot becomes unavailable if occupancy reports occupied.
- Slot status `undefined` vs `"available"`—both should be treated as available (Guidance does; Kiosk may not).

## Success Criteria
**How will we know when we're done?**

- All Guidance endpoints have integration tests; `npm run test` passes.
- assign-slot reserves the slot (status → reserved or session-link) until session creation or TTL.
- No two concurrent assign-slot calls return the same slot.
- Kiosk and Guidance available-slots return **equivalent** results for the same filters (zone, floor, slot_type): same set of slots; response shape may differ (Guidance grouped by zone, Kiosk flat). Both use the same underlying helper.

## Constraints & Assumptions
**What limitations do we need to work within?**

- **Technical**: Lot model stores slot status/isOccupied; reservation must update Lot or use a separate store.
- **Auth**: All Guidance endpoints require JWT authentication (existing).
- **Backward compatibility**: assign-slot response shape should remain compatible; clients may not expect a "reservation" flow.
- **Assumptions**: Reservation is **advisory** in V1—session creation does not require `zone_id`/`slot_id`; driver parks and occupancy reports occupied to finalize. Reservation TTL (e.g., 5–10 min) releases the slot if unused. Optional session link (reserve first, pass to session) may be added in a follow-up.

## Questions & Open Items
**What do we still need to clarify?**

- **Reservation strategy**: Update Lot slot status to `reserved` + `reserved_until`? Or create a separate `SlotReservation` collection? (Design doc recommends Lot update.)
- **Session link**: Session creation does not currently accept `zone_id`/`slot_id`. V1 uses advisory reservation only; optional session link may be added later.
- **entry_gate_id / nearest**: Nearest-slot-by-gate is **deferred**: gates lack grid coordinates today. Only use `entry_gate_id` for nearest-slot when layoutData entry positions exist.
- **Shared helper**: Extract `getAvailableSlotsFromLot(lot, filters)` used by both Guidance and Kiosk. (Planned in design.)
