# Frontend: Slot Display Convention

## Business Rule

**Zones** use letters (A, B, C … Z, AA, AB, …).  
**Slots** store only digits (e.g. `"1"`, `"2"`, `"12"`).

The full human-readable label for a slot is composed on the frontend, not stored in the backend.

---

## Display Format

To display a slot cell in the UI:

```
displayLabel = zoneCharacter + slotNumber
```

### Example

| Zone `zoneName` | Slot `slotNumber` | Display |
|-----------------|-------------------|---------|
| A               | 1                 | A1      |
| A               | 2                 | A2      |
| B               | 1                 | B1      |
| B               | 12                | B12     |

### Where to get zone and slot data

1. **Zone character**: Use `zone.zoneName` from the zone object.
   - If `zoneName` was not set at creation, the backend auto-assigns A, B, C … by zone index (first zone = A, second = B, etc.).
   - Use the first character (or full `zoneName` if it’s a single letter) as the zone prefix.

2. **Slot number**: Use `slot.slotNumber` directly from the slot object.
   - API enforces digits-only (e.g. `"1"`, `"2"`, `"12"`).
   - Do **not** expect or rely on formats like `"A-1"` or `"A1"` in `slotNumber`.

### Implementation pattern

```javascript
// When rendering a slot
function getSlotDisplayLabel(zone, slot) {
  const zoneChar = (zone?.zoneName || "A").trim();
  const slotNum = (slot?.slotNumber || "").toString().trim();
  return zoneChar + slotNum;
}
```

Use this pattern consistently for:
- Zone layout / map views
- Slot lists
- Search / wayfinding results
- Parking guidance / kiosk displays

---

## Why this design

- **Separation of concerns**: Zone identity (A, B, C) lives in the zone; slot identity is numeric within that zone.
- **No A-1 in slot name**: Slots are named with digits only; the zone letter is not repeated in each slot name.
- **Backend validation**: The API rejects non-numeric `slotNumber` values and duplicate slot numbers within a zone.

---

## API constraints (for reference)

- `slotNumber`: required, digits only, max 64 chars
- `slotNumber` must be unique per zone
- `zoneName`: optional; if omitted on zone creation, backend assigns A, B, C … by zone index
