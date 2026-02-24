# Design Verification: Lot / Zone / Slot Backend

**Scope:** Lot document schema (MongoDB/Mongoose), ZoneController API and allowlists, and related concurrency/data-integrity design.  
**Method:** backend-patterns skill + database-schema-designer skill, plus findings from [find-bugs-lot-zone-interaction](../implementation/find-bugs-lot-zone-interaction.md) and chat (Option A: mapLayout removed from updateZone).  
**Date:** 2025-02-24 (design); runtime verification of slot update concurrency on 2026-02-24.

---

## 1. Context from This Chat

- **Admin workflow:** Lot → Zone → Slots → (maybe path), grid-style (e.g. base-building game). Layout and slots are defined at **creation time** (createZone with mapLayout); slot-level changes via PATCH slot or OccupancyController.
- **Option A implemented:** `mapLayout` removed from `updateZone` allowlist. Only `zoneName`, `floor`, `totalSpace`, `gates` are updatable via PUT zone. This prevents one request from wiping all slots and slot-level state (`isOccupied`, etc.).
- **Concurrency:** ZoneController zone mutations use `saveLotWithRetry` (optimistic locking); slot updates use atomic `Lot.updateOne` with arrayFilters (updateSlot, reportOccupancy). LotController.updateLot uses an allowlist and does not touch `zones`.

---

## 2. Backend-Patterns Verification

### 2.1 RESTful API Structure

| Pattern | Status | Notes |
|--------|--------|-------|
| Resource-based URLs | ✅ | `/api/lots`, `/api/lots/:lot_id/zones`, `/api/lots/:lot_id/zones/:zone_id`, `/api/lots/:lot_id/zones/:zone_id/slots`, `/api/lots/:lot_id/zones/:zone_id/slots/:slot_id` |
| GET list / GET one / POST / PUT or PATCH / DELETE | ✅ | Lots: CRUD. Zones: list, create, get, update, delete. Slots: list, PATCH. Occupancy: GET history, POST report. |
| Nested resources under parent | ✅ | Zones under lot, slots under zone; `mergeParams: true` so `lot_id` flows correctly. |
| Route order (specific before generic) | ✅ | `/:zone_id/slots` and `/:zone_id/slots/:slot_id` declared before `/:zone_id` so "slots" and "occupancy" are not parsed as zone_id. |

**Verdict:** REST structure is consistent and follows resource hierarchy.

### 2.2 Allowlisting and Input Sanitization

| Endpoint | Allowlist | Logic |
|----------|-----------|--------|
| PUT /api/lots/:lot_id | `lotName`, `address`, `capacity` | LotController: zones, lot_id, ongoing_count excluded → no cross-controller wipe. |
| PUT /api/lots/:lot_id/zones/:zone_id | `zoneName`, `floor`, `totalSpace`, `gates` | **mapLayout excluded (Option A)** → layout/slots only at createZone or PATCH slot / occupancy. |
| PATCH .../slots/:slot_id | `status`, `slot_type`, `isOccupied` | ZoneController: enum checks for status and slot_type. |

**Verdict:** Allowlists are aligned with responsibility split and chat decisions; design is up-to-standard and logic is sound (no accidental wipe of zones or slots via a single update).

### 2.3 Error Handling and Concurrency

| Concern | Implementation |
|---------|----------------|
| 404 for missing lot/zone/slot | All handlers resolve parent/child and return 404 before mutating. |
| 409 on concurrent modification | `saveLotWithRetry` throws `ConcurrentModificationError` after one retry on VersionError; ZoneController returns 409. |
| 500 for unexpected errors | try/catch with console.error and generic message. |
| Operational vs programming errors | No custom ApiError class; 409 is the only distinct client error for concurrency. |

**Verdict:** Error handling is consistent; 409 for concurrent zone mutations is appropriate. Optional improvement: central error handler and structured logging (backend-patterns).

### 2.4 Auth and Middleware

- All lot/zone/slot routes go through `authenticate` (JWT).
- No per-lot or per-zone authorization (any authenticated user can modify any lot/zone/slot)—documented as existing design choice, not a new gap.

**Verdict:** Matches described design; RBAC would be an enhancement, not a correction to current design.

---

## 3. Database-Schema-Designer Verification (NoSQL / Mongoose)

### 3.1 Embedding vs Reference (MongoDB)

| Factor | Embed | Reference |
|--------|--------|-----------|
| Access pattern | Read together | Read separately |
| Relationship | 1:few | 1:many |
| Update frequency | Rarely | Frequently |

**Current design:** Lot embeds zones; each zone embeds mapLayout (row, column, layoutData, slots); slots are embedded. Access pattern: almost always “lot with its zones and slots” (wayfinding, admin grid, occupancy). Zones/slots are not queried independently at scale. **Structural changes (add/remove slots) are frequent** (admin grid workflow), not rare; slot-level state (e.g. isOccupied, status) is also updated often. Both layout and state changes are common.

**Verdict:** Embedding is appropriate because lots are read together with zones and slots. The design accommodates frequent structural changes (add/remove slots) via createZone for new layout and PATCH slot / occupancy for state; mapLayout is intentionally not updatable via PUT zone (Option A) to avoid accidental wipe. Aligns with database-schema-designer guidance (embed when read together and relationship is 1:few).

### 3.2 Document Size and Growth

- MongoDB document limit 16MB. A single Lot holds all zones and slots; large lots (many zones × many slots) could approach that limit.
- Mitigation: document size is a known constraint; if lots grow very large, consider splitting (e.g. zones or slots in separate collection with lot_id reference) or pagination of zones/slots in API.

**Verdict:** Acceptable for typical parking-lot scale; documented as a future consideration.

### 3.3 Schema Constraints and Data Integrity

| Element | Implementation |
|---------|----------------|
| Primary key / stable ID | Lot: `lot_id` (String, unique, indexed). Zone: `zone_id` (string) or `zoneID` (ObjectId). Slot: `slot_id`, `slotNumber`, or `slotID`. |
| Required fields | Lot: lotName, address, capacity. Zone: zoneName, floor, totalSpace, mapLayout. Slot: slotNumber, position (row, column). MapLayout: row, column. |
| Enums | slot_type (SLOT_TYPES), status (available, unavailable, reserved), gate status, gateType. |
| Defaults | ongoing_count 0, isOccupied false, status "available", slot_type "regular", timestamps. |
| Immutable / not updatable via API | zones (via LotController), mapLayout (via updateZone after Option A). |

**Verdict:** Required fields, enums, and defaults support data integrity. Allowlists enforce “immutability” of zones and mapLayout at the API layer.

### 3.4 Indexing

- **Lot:** `lot_id` unique and indexed → all lookups by lot_id are efficient (findOne, updateOne with arrayFilters).
- No compound indexes on embedded paths; access is always by lot_id then in-memory filter by zone_id/slot_id. For embedded design this is normal.

**Verdict:** Indexing matches access pattern (query by lot_id). No change needed for current design.

### 3.5 Timestamps and Versioning

- Lot: `created_at`, `updated_at` (timestamps: true). Mongoose default `__v` is present (not disabled) → used by `saveLotWithRetry` for optimistic locking.
- Zone: `lastUpdated` set on zone mutations.

**Verdict:** Timestamps and version key support auditing and concurrency; design is consistent.

### 3.6 Referential Integrity (Cross-Collection)

- SlotOccupancyHistory stores lot_id, zone_id, slot_id (resolved strings). Deleting a lot (or zone/slot) does not cascade to history; find-bugs report documents this as a known gap (orphan references).
- Design choice: history is append-only; referential cleanup or “block delete if dependents exist” can be added later.

**Verdict:** Documented trade-off; not in scope for this verification.

---

## 4. Logic Consistency Summary

| Question | Answer |
|----------|--------|
| Can a single PUT overwrite all zones? | No. LotController allowlist excludes `zones`. |
| Can a single PUT overwrite mapLayout and wipe slots? | No. Option A: mapLayout removed from updateZone allowlist. |
| Who can change slot layout/structure? | createZone (initial layout); structural change = new zone or future “replace layout” endpoint. |
| Who can change slot state (status, isOccupied)? | PATCH slot and OccupancyController (atomic updates). |
| Are zone-level and slot-level updates separated? | Yes. updateZone = zone-level only; slot-level = PATCH slot + occupancy. |
| Is concurrent write conflict handled? | Yes. saveLotWithRetry + 409 for zone mutations; atomic updateOne for slot updates. |

The design is **consistent with the intended admin flow** (lot → zone → slots → path) and **up-to-standard** for allowlisting, REST layout, embedding choice, and concurrency handling.

---

## 5. Recommendations (Optional Improvements)

- **Backend-patterns:** Add a central error handler and optional request validation (e.g. body schema for createZone/updateZone) to return 400 before DB access.
- **Database-schema-designer:** If document size becomes an issue, consider extracting zones (or zones + slots) into a separate collection with lot_id reference and indexes on lot_id.
- **Docs:** Keep knowledge-zone-controller and find-bugs-lot-zone-interaction in sync with allowlists and resolution status (already done for Option A).

---

## 6. Verification Checklist (Abridged)

| Item | Status |
|------|--------|
| REST resource hierarchy and HTTP methods | ✅ |
| Allowlists prevent cross-controller / accidental wipe | ✅ (Lot + Zone updateZone) |
| mapLayout not updatable via PUT zone (Option A) | ✅ |
| Slot updates atomic where possible | ✅ |
| Optimistic locking for zone mutations | ✅ (saveLotWithRetry) |
| Embedding choice justified by access pattern | ✅ |
| lot_id indexed | ✅ |
| Required fields and enums in schema | ✅ |
| Version key for concurrency | ✅ (Mongoose default __v) |

---

## Metadata

| Field | Value |
|-------|--------|
| **Skills used** | backend-patterns, database-schema-designer |
| **References** | find-bugs-lot-zone-interaction.md, knowledge-zone-controller.md, Option A (mapLayout removed), admin flow (lot→zone→slots) |
