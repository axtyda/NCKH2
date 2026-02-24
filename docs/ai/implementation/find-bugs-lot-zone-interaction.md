# Find-Bugs Report: LotController ↔ ZoneController Interaction

**Scope:** Interaction between `LotController`, `ZoneController`, and related content (Lot model, lotHelpers, OccupancyController, routes).  
**Method:** find-bugs skill (attack surface, security checklist, verification).  
**Date:** 2025-02-23

---

## Files Reviewed

| File | Reviewed completely |
|------|----------------------|
| backend/controllers/LotController.js | Yes |
| backend/controllers/ZoneController.js | Yes |
| backend/controllers/OccupancyController.js | Yes |
| backend/models/Lot.js | Yes |
| backend/lib/lotHelpers.js | Yes |
| backend/routes/LotRoutes.js | Yes |
| backend/routes/zoneRoutes.js | Yes |
| backend/routes/occupancyRoutes.js | Yes |
| backend/server.js (mount points) | Yes |

---

## Attack Surface (Relevant to Interaction)

- **LotController:** `req.body` (createLot, updateLot), `req.query` (getAllLots), `req.params.lot_id`.
- **ZoneController:** `req.params.lot_id, zone_id, slot_id`, `req.body` (createZone, updateZone, updateSlot).
- **Shared resource:** Single Lot document (zones/slots embedded). Writes: LotController (create, update, delete), ZoneController (zone/slot CRUD), OccupancyController (slot status + history).
- **Auth:** All these routes go through `authenticate`; no per-lot or per-zone authorization.

---

## Security Checklist (Interaction-Relevant)

- **Injection:** N/A (Mongoose; params/body not interpolated into raw queries).
- **Auth:** All endpoints behind `authenticate` — OK.
- **Authorization/IDOR:** No check that the user “owns” the lot; any authenticated user can update/delete any lot and modify any zone/slot. **Not a new bug** for this report; same as existing design.
- **Race conditions:** Read-then-write on the same Lot document in multiple controllers — **see findings**.
- **Business logic / data integrity:** updateLot can overwrite zones — **see findings**.

---

## Findings (Prioritized)

### 1. LotController updateLot allows overwriting zones (cross-controller data wipe) — **FIXED**

- **File:Line:** backend/controllers/LotController.js:117–130  
- **Severity:** **High**  
- **Problem:** `updateLot` passes the full `req.body` as `updateData` to `findOneAndUpdate({ lot_id }, updateData, { new: true, runValidators: true })`. The Lot schema has a top-level `zones` array. So a client can send `PUT /api/lots/:lot_id` with body `{ "zones": [] }` or `{ "zones": [ ... ] }` and overwrite or replace all zones that were created and managed via ZoneController (and OccupancyController’s in-place slot updates). That breaks the intended split of responsibility: LotController for lot-level fields, ZoneController for zones/slots.  
- **Evidence:** Lot schema (Lot.js:90) defines `zones: { type: [ZoneSchema], default: [] }`. No allowlist or filter in LotController.js before `findOneAndUpdate`; `updateData` is `req.body` as-is.  
- **Fix:** In `updateLot`, allowlist top-level fields that are safe to update from this API (e.g. `lotName`, `address`, `capacity`). Do **not** pass `zones`, `lot_id`, or `ongoing_count` (if that is managed only by session logic). Build a sanitized object from `req.body` and pass that to `findOneAndUpdate`.  
- **References:** OWASP A04:2021 Insecure Design (unintended data overwrite); consistency with ZoneController’s allowlist pattern (e.g. updateZone’s `allowed` array).
- **Resolution (2025-02-23):** Implemented allowlist in LotController: `UPDATE_LOT_ALLOWED_FIELDS = ['lotName', 'address', 'capacity']`. Only these keys from `req.body` are copied into `updateData`; `zones`, `lot_id`, `ongoing_count`, and timestamps are excluded. API contract documented in `docs/ai/implementation/knowledge-lot-controller.md` (section “PUT /api/lots/:lot_id contract”).

---

### 2. Race condition (TOCTOU) on shared Lot document — **MITIGATED**

- **File:Line:** Multiple: LotController (updateLot, deleteLot), ZoneController (createZone, updateZone, deleteZone, updateSlot), OccupancyController (reportOccupancy).  
- **Severity:** **Medium**  
- **Problem:** All of these load the Lot (or a lean copy), mutate in memory, then `save()`. Two concurrent requests can read the same version, then each write back; the second save overwrites the first (last write wins). Examples: (1) User A deletes a zone while User B updates a slot in that zone — one change is lost. (2) OccupancyController resolves lot/zone/slot, then does a second `Lot.findOne`, mutates a slot, and saves — a concurrent ZoneController `updateZone` or `deleteZone` could be overwritten or vice versa. (3) updateLot (especially with no allowlist) can overwrite concurrent zone/slot changes.  
- **Evidence:** ZoneController and OccupancyController use `findOne` → mutate subdocs → `lot.save()`. LotController uses `findOneAndUpdate` for update (atomic for that single op) but delete is findOne then deleteOne; and without allowlist, update can still overwrite zones. No optimistic locking (version field) or atomic array updates (e.g. positional `$`) in the reviewed code.  
- **Fix:** (1) Add an allowlist to `updateLot` (see Finding 1) so at least zone/slot data is not overwritten by a single request. (2) For deeper hardening: consider a document version field and optimistic locking on Lot, or move hot-path slot updates to atomic updates (e.g. `Lot.updateOne` with arrayFilters) where possible.  
- **References:** TOCTOU; OWASP A04:2021 Insecure Design (concurrent modification).  
- **Resolution (2025-02-23):** **Option A + B implemented.** (A) ZoneController createZone, updateZone, deleteZone use `saveLotWithRetry` (backend/lib/lotConcurrency.js): on Mongoose VersionError, retry once (re-fetch Lot, re-apply mutation, save); if retry also hits VersionError, return **409 Conflict**. (B) OccupancyController.reportOccupancy uses a single read (resolve) then **atomic** `Lot.updateOne` with arrayFilters for slot status (no second findOne/save). ZoneController.updateSlot uses **atomic** `Lot.updateOne` with arrayFilters. Hot-path slot updates no longer do read-modify-save on the whole Lot. See “How to test concurrency” below.

---

### 3. updateZone can replace entire mapLayout and wipe slots — **FIXED**

- **File:Line:** backend/controllers/ZoneController.js:118–121  
- **Severity:** **Medium**  
- **Problem:** `updateZone` allowlists `["zoneName", "floor", "totalSpace", "mapLayout", "gates"]`. So a client can send `PUT /api/lots/:lot_id/zones/:zone_id` with `mapLayout: { row: 0, column: 0, layoutData: [], slots: [] }` and replace the whole mapLayout, removing all slots. That may be intentional (replace layout) but is a sharp tool: one request can undo all slot configuration and any slot-level state (e.g. isOccupied) maintained by ZoneController/OccupancyController.  
- **Evidence:** Line 119: `if (updateData[key] !== undefined) lot.zones[zIndex][key] = updateData[key];` — so `mapLayout` is assigned as a whole. No check that slots are non-empty or that this is a “replace layout” intent.  
- **Fix:** Either (a) remove `mapLayout` from the allowlist and only allow zone-level fields (slots changed only via createZone or PATCH slot/occupancy), or (b) document that mapLayout replacement wipes slots and require a confirmation or separate “replace layout” endpoint, and/or validate minimum structure (e.g. slots array present) before assigning.  
- **References:** Business logic / data integrity; interaction with OccupancyController (slot status lives in same doc).
- **Resolution:** Option (a) implemented: `mapLayout` removed from updateZone allowlist. Zone-level fields only: `zoneName`, `floor`, `totalSpace`, `gates`. Layout/slots are set at zone creation (createZone) or via PATCH slot / OccupancyController.

---

### 4. Delete lot leaves orphan references (related content) — **RESOLVED via soft delete**

- **File:Line:** backend/controllers/LotController.js (deleteLot); related models (Session, Kiosk, Device, SlotOccupancyHistory) reference `lot_id`.  
- **Severity:** **Low**  
- **Original Problem:** `deleteLot` used to hard-delete the Lot document (`Lot.deleteOne({ lot_id })`). Other collections (Session, Kiosk, Device, SlotOccupancyHistory) store `lot_id`, so deleting a lot could leave sessions, kiosks, devices, and occupancy history pointing at a non-existent lot.  
- **Resolution (2025-02-24):** `Lot` schema now has lifecycle fields `status: 'active' | 'archived'` and `archived_at: Date`. `deleteLot` has been changed to **soft-delete** by setting `status = 'archived'` and `archived_at = now` instead of removing the document. Repeated calls are idempotent (return 200 and "already archived"). `getAllLots` now returns only `status: 'active'` by default, with an optional `status` query (`active` | `archived` | `all`). Because the Lot document remains present, cross-collection references by `lot_id` are no longer orphaned at the DB level; archived lots are simply not used for new operations.  
- **Follow-up policy:** Future controllers that create operational data (e.g. new Sessions or Kiosks) should reject operations that target `status: 'archived'` lots so archived lots are read-only.  
- **References:** Referential integrity; OWASP A04:2021 Insecure Design (lifecycle) — now addressed by soft-delete semantics.

---

### 5. OccupancyController double read of Lot (consistency + race) — **FIXED**

- **File:Line:** backend/controllers/OccupancyController.js:25 and 52–54  
- **Severity:** **Low**  
- **Problem:** `reportOccupancy` first calls `resolveLotZoneSlot(lot_id, zone_id, slot_id)` which does `Lot.findOne({ lot_id }).lean()`. Then it does a second `Lot.findOne({ lot_id })` to get `lotDoc` for in-place slot update and save. Between the two reads, another request (e.g. ZoneController deleteZone or updateZone) can change or remove the zone/slot. The code then does findIndex on `lotDoc.zones` and mutates; if the structure changed, indices could be wrong or the wrong slot could be updated; if the zone was deleted, zIndex could be -1 and the slot update is skipped (no error returned to client).  
- **Evidence:** Lines 25 vs 52: two separate Lot finds. No single atomic read-modify-write or version check.  
- **Fix:** Use a single read of the Lot (non-lean if you need to save), resolve zone/slot from that document, then mutate and save. Optionally use atomic update (e.g. `Lot.updateOne` with positional `$` and `arrayFilters`) so the update is conditional on the zone/slot still existing.  
- **References:** Race condition; consistency between “resolve” and “update” views of the same document.  
- **Resolution (2025-02-23):** Single read (resolve) only; slot update is now an atomic `Lot.updateOne` with arrayFilters (no second findOne or save). See Finding 2 resolution.  
- **Runtime verification (2026-02-24):** Debug-mode instrumentation on `reportOccupancy` confirmed that each valid call performs a single atomic `Lot.updateOne` that matches and modifies exactly one slot document (no second read, no index-based mutation), eliminating the original race and “wrong slot updated” risk.

---

## Summary Table

| # | Severity | File(s) | Issue |
|---|----------|---------|--------|
| 1 | High | LotController.js | updateLot passes full body → can overwrite zones (cross-controller). **FIXED:** allowlist. |
| 2 | Medium | LotController, ZoneController, OccupancyController | Read-then-write on same Lot → last write wins. **MITIGATED:** retry-on-VersionError + atomic slot updates. |
| 3 | Medium | ZoneController.js | updateZone allows full mapLayout replace → can wipe slots. **FIXED:** mapLayout removed from allowlist. |
| 4 | Low | LotController + related models | Delete lot did not cascade or block on sessions/kiosks/history. **RESOLVED:** soft delete (archived lots kept; references remain valid). |
| 5 | Low | OccupancyController.js | Double read of Lot between resolve and update → consistency/race. **FIXED:** single read + atomic update. |

---

## Checklist Summary (Interaction-Relevant)

- **Injection:** Clean (Mongoose).  
- **Auth:** Clean (authenticate on all routes).  
- **Authorization/IDOR:** Not verified per-lot; any authenticated user can touch any lot/zone — design choice, not new.  
- **Race conditions:** Issues found (Findings 2, 5).  
- **Business logic / data integrity:** Issues found (Findings 1, 3, 4).  

---

## How to test concurrency

- **Script:** From repo root, with server and DB running and a lot that has at least one zone:
  ```bash
  BASE_URL=http://localhost:5000 AUTH_HEADER="Bearer <your-jwt>" node backend/scripts/test-lot-concurrency.js <lot_id> <zone_id>
  ```
  The script sends two concurrent `PUT /api/lots/:lot_id/zones/:zone_id` requests (same zone). One should return 200; the other 200 (retry succeeded) or **409 Conflict** (retry also hit a concurrent change). If you never see 409, try running the script several times or increase server load so both requests overlap.
- **Manual:** In two terminals, run two `curl` requests at the same time that modify the same Lot (e.g. two zone updates, or one zone delete and one zone update). Check that one succeeds and the other gets 200 after retry or 409.

## Areas Not Fully Verified

- Whether any tests cover concurrent Lot/zone/slot updates or updateLot with `zones` in body.  
- Whether Session/Kiosk/Device APIs enforce or document behavior when `lot_id` is deleted.  
- Frontend or other callers that might send `zones` or `mapLayout` in update payloads (would strengthen evidence for 1 and 3).
