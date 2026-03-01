---
phase: design
title: System Design & Architecture - Guidance Improvements
description: Atomic slot assignment, shared available-slots logic, and integration test design for the Guidance system
---

# System Design & Architecture — Guidance Improvements

## Architecture Overview
**What is the high-level system structure?**

```mermaid
graph TD
  Kiosk[Kiosk / Signage Client] -->|assign-slot, available-slots, route| GuidanceAPI[/api/guidance]
  Kiosk -->|available-slots| KioskAPI[/api/kiosks]
  GuidanceAPI --> Auth[Auth Middleware]
  GuidanceAPI --> GuidanceController[Guidance Controller]
  KioskAPI --> KioskController[Kiosk Controller]
  GuidanceController --> slotAssignmentService[slotAssignmentService]
  GuidanceController --> slotAvailability[slotAvailability lib]
  KioskController --> slotAvailability
  GuidanceController --> LotHelpers[Lot Helpers]
  slotAssignmentService --> Lot[(Lot Model)]
  slotAvailability --> Lot
  Lot --> MongoDB[(MongoDB)]

  Occupancy[Occupancy / IoT] -->|reportOccupancy| Lot
```

- **GuidanceController** orchestrates available-slots, assign-slot, and route. Uses **slotAssignmentService** for atomic reservation and **slotAvailability** for shared available-slots logic.
- **slotAssignmentService** (new): Finds candidates, applies conditional reservation (Lot slot update), returns assigned slot. Retries with next candidate if update races with another request.
- **slotAvailability** (lib): Shared by Guidance and Kiosk for filtering available slots.
- **Lot model** remains source of truth for slot `status` and `isOccupied`; reservation adds `status: "reserved"` and optional `reserved_until`.

## Data Models
**What data do we need to manage?**

### Option A: Reserve via Lot slot (no new collection)

Extend slot semantics in Lot:

| Field | Current | With reservation |
|-------|---------|------------------|
| `status` | available, unavailable, reserved | Same; use `reserved` for assigned-but-not-parked |
| `reserved_until` | — | **New** (optional). ISO timestamp; slot auto-released after TTL |
| `reserved_session_id` | — | **New** (optional). Links reservation to session when created |

- **Pros**: No new collection; slot state in one place.
- **Cons**: Lot document updates; need background job or lazy release for TTL.

### Option B: SlotReservation collection

```javascript
{
  reservation_id: String,    // RES-xxx
  lot_id: String,
  zone_id: String,
  slot_id: String,
  reserved_at: Date,
  expires_at: Date,
  session_id: String | null  // set when session created
}
```

- **Pros**: Clean separation; easy TTL query (`expires_at < now`).
- **Cons**: Extra collection; Guidance must join with Lot for slot details.

### Recommendation

**Option A** (Lot slot update) is preferred for V1: reuses existing slot schema, avoids new collection. Add `reserved_until` (and optionally `reserved_session_id`) to SlotSchema. Use a **periodic cleanup** or **on-read check** to treat `reserved_until < now` as released (set status back to available).

### Session model

Session does **not** currently store `zone_id` or `slot_id`. For atomic assign-slot:

1. **assign-slot** sets slot `status: "reserved"`, `reserved_until: now + 10min`.
2. Client creates session via **guestEntry** or **unifiedEntry** with `gate_id` (existing). Session creation does **not** need to accept slot—the reservation is advisory.
3. When driver parks, **occupancy** reports occupied → slot becomes unavailable. If session never created, reservation expires.

**Occupancy precedence**: Occupancy reports override reservation. When occupancy reports "occupied", the slot becomes unavailable regardless of `status: "reserved"`. The occupancy service is authoritative for slot state.

**Alternative**: Add optional `zone_id`, `slot_id` to session create body. Session then links to the reserved slot; reservation is "claimed" when session is created. Defer to planning if scope allows.

## API Design
**How do components communicate?**

### Existing endpoints (unchanged paths, updated behavior)

| Endpoint | Method | Change |
|----------|--------|--------|
| `GET /api/guidance/lots/:lot_id/available-slots` | GET | Use shared helper; add floor to Kiosk for consistency |
| `POST /api/guidance/lots/:lot_id/assign-slot` | POST | **Atomic**: update slot status→reserved, reserved_until, then return |
| `GET /api/guidance/lots/:lot_id/route` | GET | No change |

### assign-slot request/response (backward compatible)

**Request** (unchanged):
```json
{
  "entry_gate_id": "optional",
  "zone_id": "optional",
  "preferred_slot_type": "optional",
  "user_id": "optional"
}
```

**Response** (extended, backward compatible):
```json
{
  "message": "Slot assigned",
  "data": {
    "lot_id": "...",
    "entry_gate_id": null,
    "assigned": {
      "slot_id": "...",
      "slot_number": "...",
      "zone_id": "...",
      "zone_name": "...",
      "floor": 1,
      "position": { "row": 1, "column": 3 },
      "reserved_until": "2025-02-28T12:40:00.000Z"
    }
  }
}
```

- `reserved_until`: Client may display "reserved until X"; server treats slot as reserved until then.

### Shared available-slots helper

**New**: `lib/slotAvailability.js` (or extend `lotHelpers`):

```javascript
/**
 * Get available slots from lot. Used by Guidance and Kiosk.
 * @param {Object} lot - Lot document (lean)
 * @param {Object} filters - { zone_id?, slot_type?, floor? }
 * @param {Object} options - { groupByZone: boolean } (Guidance groups, Kiosk flat)
 */
function getAvailableSlotsFromLot(lot, filters = {}, options = {});
```

**Availability filter**: A slot counts as available only if:
- `!isOccupied` (occupancy not reported as occupied)
- AND `status === "available"` OR (`status === "reserved"` AND `reserved_until < now`)

- Both controllers call this; Kiosk adds `floor` query param to match Guidance.

## Component Breakdown
**What are the major building blocks?**

### Backend

| Component | Responsibility |
|-----------|----------------|
| **GuidanceController** | HTTP handlers; delegates to services |
| **slotAssignmentService** | Atomic assign: find candidates → update Lot slot (reserved) → return |
| **slotAvailability** (lib) | `getAvailableSlotsFromLot(lot, filters, options)` |
| **lotHelpers** | `effectiveZoneId`, `effectiveSlotId`, `getZoneFromLot`, `getSlotFromZone` (unchanged) |
| **Lot model** | Add `reserved_until` (Date), optional `reserved_session_id` (String) to SlotSchema |

### Reservation flow (assign-slot)

1. Load lot; filter zones by zone_id.
2. Find available slots (status available or reserved with expired TTL; !isOccupied).
3. Apply preferred_slot_type and load balancing (existing logic). Order candidates (e.g., by zone, slot).
4. **Conditional atomic update**: For each candidate (in order), run `Lot.updateOne` with:
   - **Filter**: slot must still be available (status available, !isOccupied, reserved_until not set or expired) in `arrayFilters`.
   - **Update**: `$set` `status: "reserved"`, `reserved_until: now + TTL_MS`.
   - If `modifiedCount === 0`, another request won the race; **retry with next candidate**.
   - If `modifiedCount === 1`, return assigned slot.
5. Return assigned slot with `reserved_until`. If all candidates raced and lost, return `assigned: null`.
6. **Cleanup**: On read (available-slots, assign-slot), treat `reserved_until < now` as available. Optional periodic job to reset stale `status` to `"available"`.

## Design Decisions
**Why did we choose this approach?**

| Decision | Rationale |
|----------|-----------|
| Reserve in Lot slot | No new collection; aligns with existing slot status flow |
| 10min TTL | Balances "driver on the way" vs releasing unused slots. Env `RESERVATION_TTL_MINUTES` (default 10). |
| Shared slotAvailability | DRY; consistent behavior between Guidance and Kiosk |
| entry_gate_id for nearest | Deferred: gates have no grid coords; slot positions exist. Future: add entry cell to layoutData, compute distance |
| No session link in V1 | Session create flow unchanged; reservation is advisory. Can add session_id in follow-up |

## Non-Functional Requirements
**How should the system perform?**

- **Performance**: assign-slot single Lot update per attempt; available-slots reads Lot once.
- **Concurrency**: Conditional `updateOne` with arrayFilters; retry with next candidate on race. Two concurrent calls get different slots.
- **Configuration**: `RESERVATION_TTL_MINUTES` env var (default 10). Optional in `.env`.
- **Security**: JWT required (existing). No new auth scope.
- **Reliability**: If Lot update fails, return 500; no partial state.
