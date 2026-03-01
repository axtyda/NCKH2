---
phase: implementation
title: Implementation Guide - Guidance Improvements
description: Technical notes for atomic assign-slot, shared slotAvailability, and Guidance tests
---

# Implementation Guide — Guidance Improvements

## Development Setup
**How do we get started?**

- Prerequisites: Node.js, MongoDB, existing backend setup (see [knowledge-backend.md](knowledge-backend.md))
- Run tests: `cd backend && npm test -- guidance.integration` (or full suite)
- Env: Add `RESERVATION_TTL_MINUTES=10` (optional) to `.env`

## Code Structure
**How is the code organized?**

| File | Purpose |
|------|---------|
| `backend/controllers/GuidanceController.js` | HTTP handlers; delegates to slotAssignmentService, slotAvailability |
| `backend/services/slotAssignmentService.js` | **New**. Atomic assign logic |
| `backend/lib/slotAvailability.js` | **New**. Shared getAvailableSlotsFromLot |
| `backend/lib/lotHelpers.js` | effectiveZoneId, effectiveSlotId, getZoneFromLot, getSlotFromZone |
| `backend/models/Lot.js` | SlotSchema: add reserved_until, reserved_session_id |
| `backend/__tests__/guidance.integration.test.js` | **New**. Integration tests |

## Implementation Notes
**Key technical details:**

### Slot reservation (assign-slot)

1. **Find candidates**: Same as today—filter zones, slots with status available and !isOccupied. Also exclude slots where `reserved_until > now` (still reserved).
2. **Pick slot**: Existing priority (disabled > VIP > electric > regular …) and load balancing.
3. **Atomic update**: `Lot.updateOne` with `$set`:
   - `zones.$[z].mapLayout.slots.$[s].status` = `"reserved"`
   - `zones.$[z].mapLayout.slots.$[s].reserved_until` = `new Date(Date.now() + TTL_MS)`
4. **arrayFilters**: Use `lotConcurrency.slotArrayFilters(zone_id, slot_id)` (existing pattern from occupancyService).

### slotAvailability helper

```javascript
// lib/slotAvailability.js
function getAvailableSlotsFromLot(lot, filters = {}, options = {}) {
  const { zone_id, slot_type, floor } = filters;
  const { groupByZone = true } = options;
  let zones = lot.zones || [];
  if (zone_id) zones = zones.filter(z => ...);
  if (floor != null) zones = zones.filter(z => z.floor === parseInt(floor, 10));
  // Filter slots: (status undefined|null|"available") && isOccupied !== true
  //   and (reserved_until not set or reserved_until < now)
  // Return groupByZone ? byZone : flat
}
```

### Kiosk alignment

- Kiosk `getAvailableSlots` currently uses inline logic. Replace with `getAvailableSlotsFromLot(lot, { zone_id, slot_type, floor }, { groupByZone: false })`.
- Add `floor` to Kiosk route query params and pass to helper.

## Integration Points
**How do pieces connect?**

- **GuidanceController** → slotAssignmentService.assignSlot, slotAvailability.getAvailableSlotsFromLot
- **KioskController** → slotAvailability.getAvailableSlotsFromLot
- **OccupancyController** / occupancyService: Unchanged. When occupancy reports "occupied", slot becomes unavailable; reserved slot can be overwritten by occupancy (occupancy wins).
- **Lot model**: SlotSchema extended; no migration needed for existing docs (optional fields).

## Error Handling
**How do we handle failures?**

- 404: Lot not found, slot not found (route)
- 400: slot_id required (route)
- 500: DB/update error; log and return generic message
- assign-slot returns 200 with `assigned: null` when no slots (existing behavior)

## Security Notes
**What security measures are in place?**

- All Guidance routes require `authenticate` (JWT). No new auth.
- Input validation: zone_id, slot_type, floor, entry_gate_id—sanitize as needed.
