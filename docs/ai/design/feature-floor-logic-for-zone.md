---

## phase: design

title: System Design & Architecture - Floor Logic for Zone
description: Define floor-handling behavior and API contracts for zones in multi-floor parking lots

# System Design & Architecture — Floor Logic for Zone

## Architecture Overview

**What is the high-level system structure?**

- Floor logic for zones lives primarily in:
  - `backend/controllers/ZoneController.js` (`createZone`, possibly helpers).
  - Supporting helpers in `backend/lib/lotHelpers.js` / `backend/lib/lotConcurrency.js`.
  - `backend/models/Lot.js` (`ZoneSchema.floor`).
- Lot and zone flows remain as-is:
  - `LotController` handles lot-level CRUD.
  - `ZoneController` manages zones and their metadata, including `floor`.

```mermaid
graph TD
  Client -->|HTTP| API[/Express Server/]
  API -->|/api/lots| LotController
  API -->|/api/lots/:lot_id/zones| ZoneController
  ZoneController --> LotModel[(Lot & Zone Schema)]
  ZoneController --> LotHelpers
  ZoneController --> LotConcurrency
  LotModel --> MongoDB[(MongoDB)]
```



Key components and responsibilities:

- **ZoneController**
  - Owns the logic for reading and writing `zone.floor`.
  - Applies defaults and (if enabled) floor suggestion logic on `createZone`.
- **LotModel / ZoneSchema**
  - Persist numeric `floor` values for each zone.
- **LotHelpers / LotConcurrency**
  - Ensure safe concurrent updates when multiple zones are created/updated on the same lot.

## Data Models

**What data do we need to manage?**

- `Lot` (unchanged structurally)
  - `lot_id: string`
  - `zones: [ZoneSchema]`
- `ZoneSchema` (existing)
  - `floor: Number` — floor index for this zone.
- Potential additions (to be evaluated):
  - Optional **floor intent flag** in the request, not persisted:
    - e.g., `floorIntent: "explicit" | "auto-next-upper" | "auto-next-lower"`.

Data flow:

- On `createZone`, the request body may send:
  - `floor` (explicit).
  - Optional `floorIntent` to hint how floor should be chosen if `floor` is omitted.
- Backend computes an **effective floor** and stores it in `zone.floor`.

## API Design

**How do components communicate?**

- **Create zone**
  - `POST /api/lots/:lot_id/zones`
  - Request body (relevant fields):
    - `zoneName: string`
    - `floor?: number`
    - `floorIntent?: "explicit" | "auto-next-upper" | "auto-next-lower"` (proposed)
    - `totalSpace?: number`
    - `mapLayout?: { row, column, layoutData, slots[] }`
  - Response:
    - 201 with created zone including resolved `floor`.

Floor-resolution contract (proposed):

1. If `floor` is **explicitly provided**, it is used as-is (subject to validation).
2. If `floor` is **omitted**:
  - If `floorIntent === "auto-next-upper"`:
    - Resolve **max floor** among existing zones for the lot and use `maxFloor + 1` (or `1` if no zones yet).
  - If `floorIntent === "auto-next-lower"`:
    - Resolve **min floor** among existing zones for the lot and use `minFloor - 1` (or `-1` if no zones yet).
  - Otherwise (no intent): default to `1` (backwards compatible behavior).

- **Update zone**
  - `PUT /api/lots/:lot_id/zones/:zone_id`
  - Question: Should `floor` be allowed to change here?
    - Option A (conservative): **Do not** allow updating `floor` through this endpoint; treat it as immutable after creation. (CHOOSE THIS OPTION)
    - Option B: Allow `floor` in an allowlist with validation (risk: reassigning zones between floors post-factum can confuse clients).

Authentication/authorization:

- Reuse existing `authenticate` middleware; no additional auth changes needed.

## Component Breakdown

**What are the major building blocks?**

- **Backend services/modules**
  - `ZoneController.createZone`
    - Extended to call a **floor resolution function** before creating a new zone.
  - `lotHelpers` (new helper function)
    - e.g., `resolveZoneFloor(lot, body)` that encapsulates the logic for defaulting/auto-next floors.
- **Frontend (reference only)**
  - May provide UI controls for:
    - Choosing `floor` explicitly.
    - Selecting “Next upper floor” or “Next lower floor” actions that map to `floorIntent`.

## Design Decisions

**Why did we choose this approach?**

- Keep floor logic **localized** in one place (a helper called from `ZoneController.createZone`) to avoid duplicating rules in multiple controllers.
- Maintain **backward compatibility**:
  - If `floor` is present, we respect it.
  - If `floor` is absent and no `floorIntent` is provided, we keep the current default of `1`.
- Represent both upper and underground floors with **integers** (positive, zero, negative) rather than introducing new string formats or enums in the schema.
- Expose **intent** via request body (optional) rather than trying to guess from `zoneName` or other weak signals.

Alternatives considered:

- Auto-increment floor purely based on existing highest/lowest floor without any `floorIntent`:
  - Rejected as it could be surprising and breaking for existing clients expecting `floor = 1` default.
- Introducing a separate `Floor` entity:
  - Rejected for now as too heavy for this project’s scope; we stick to `floor` on zones.

## Non-Functional Requirements

**How should the system perform?**

- Performance
  - Floor resolution requires scanning existing zones for a given lot (typically a small in-memory array).
  - Additional overhead is minimal and bounded by number of zones in a lot.
- Scalability
  - Logic remains per-lot in memory; no cross-lot joins or heavy queries.
- Security
  - No new endpoints; existing auth pipeline applies.
  - Input validation on `floor` (e.g., ensure numeric, bounded range if needed) protects against malformed data.
- Reliability
  - Reuse `saveLotWithRetry` for zone creation to handle concurrent creation of zones (potentially racing for the same next floor).
  - If two clients race for the same floor using `auto-next-`*, we may:
    - Either allow duplicate floors (acceptable for some deployments), or
    - Detect conflicts and return a **409** so the caller can retry with updated data (to be decided in implementation).
    - Duplicates per floor are allowed and up to the client to manage

