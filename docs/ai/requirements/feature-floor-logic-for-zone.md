---
phase: requirements
title: Requirements & Problem Understanding - Floor Logic for Zone
description: Clarify floor-handling behavior for zones in multi-floor parking lots
---

# Requirements & Problem Understanding — Floor Logic for Zone

## Problem Statement
**What problem are we solving?**

- Today, zones default their `floor` to `1` unless the client explicitly sets a value, and the backend has **no opinionated logic** for multi-floor lots (upper or underground).
- For operators configuring lots with multiple floors (e.g., B2, B1, 1, 2, 3), it is easy to misconfigure floor numbers or keep them inconsistent across zones, because the API does not help infer or validate floor intent.
- This becomes especially problematic for projects that rely on this system in **large multi-floor facilities** with both upper floors and underground levels, where incorrect floor metadata breaks wayfinding, reporting, and UX.

## Goals & Objectives
**What do we want to achieve?**

- **Primary goals**
  - Provide a **clear, documented floor model** for zones within a lot (supporting both upper floors and underground floors).
  - Add **backend floor logic** to `ZoneController` (and related helpers) so that:
    - There is a sensible, safe **default floor**.
    - We can optionally **auto-suggest or auto-derive** a floor when the intent is “upper floor” or “downstairs” based on existing zones.
  - Ensure the API contract for zone creation and update is **predictable** and **backward compatible** for existing clients.
- **Secondary goals**
  - Make it easier for frontends/clients to present a **consistent floor selector** or suggestion flow.
  - Improve documentation so new contributors understand how floor values should be handled.
- **Non-goals (explicitly out of scope)**
  - Changing the existing **Lot** schema to add a full hierarchy of buildings/blocks; we stay within the current `Lot` + `Zone` + `floor` design.
  - Implementing a full-blown **wayfinding engine** (e.g., routes between floors) — we only define floor metadata behavior.

## User Stories & Use Cases
**How will users interact with the solution?**

- As a **lot admin**, I want a **sensible default floor** when creating the first zone in a lot so that I don’t have to think about floor numbering for single-floor lots.
- As a **lot admin configuring multiple upper floors**, I want the system to **suggest the next floor number** (e.g., from 1 → 2 → 3) when I create a new zone marked as “upper floor”, so I don’t accidentally reuse or skip floors.
- As a **lot admin configuring underground floors**, I want to be able to **explicitly create negative floors** (e.g., -1, -2) and have the system validate and preserve those values so reporting and UI can distinguish basement levels.
- As a **client/frontend developer**, I want the API contract to clarify when the backend will **auto-assign** a floor and when I must **explicitly send** a `floor` value, so I can design a clear UI/UX for floor selection.

Key workflows and scenarios:

- Creating the **first zone** in a lot (single-floor vs multi-floor intent).
- Adding additional **upper-floor** zones above existing floors.
- Adding **underground** zones (negative floors) below ground level.
- Editing zone floor values (if allowed) without breaking downstream assumptions.

Edge cases to consider:

- Two clients attempt to create zones for the **same next floor** concurrently (race conditions).
- Lots that intentionally **skip** floor numbers (e.g., no floor 4).
- Migrating existing lots where all zones currently default to `floor = 1` but actually represent multiple physical levels in reality.

## Success Criteria
**How will we know when we're done?**

- The **floor behavior is fully documented** for:
  - Defaults when `floor` is omitted.
  - When and how auto-suggestion or auto-assignment can occur.
  - How upper vs underground floors are represented.
- `ZoneController` (and any helpers) implement the agreed logic and:
  - All existing tests continue to pass.
  - New tests cover the main scenarios: single-floor default, upper-floor suggestion, underground explicit floors, and concurrency edge cases.
- For new multi-floor deployments:
  - Operators can configure zones across multiple floors without ambiguity.
  - The API remains backwards compatible for existing callers that explicitly send `floor`.

## Constraints & Assumptions
**What limitations do we need to work within?**

- Technical constraints
  - We must keep the current `Lot` + `Zone` schema shape (zones have a numeric `floor`).
  - We must maintain concurrency protections already in place for zone creation (e.g., `saveLotWithRetry`).
  - We cannot add heavy database migrations that would block or rewrite large datasets in a fragile way.
- Business constraints
  - Existing integrations may already rely on `floor = 1` default behavior; any change in defaulting/auto-assignment must be **opt-in** or strictly non-breaking.
  - Some operators may have custom floor naming schemes (e.g., `P1`, `L2`), but for now we only model **numeric floors** in the backend.
- Assumptions
  - Floor numbers are integers where positive numbers represent above-ground floors and negative numbers represent underground floors.
  - The frontend (or client) can participate in conveying “upper vs downstairs” intent via request parameters/flags if needed.

## Questions & Open Items
**What do we still need to clarify?**

- Should the backend **ever auto-increment** floors, or should it only **suggest** via metadata while requiring the client to send an explicit `floor`?
- Do we need a dedicated field or flag in the request body (e.g., `floorIntent: "auto-next-upper" | "auto-next-lower"`) to clearly express “upper vs downstairs” intent?
- Should **editing a zone’s floor** be allowed after creation, and if so, what are the constraints (e.g., no overlapping semantics with other zones)?
- How should we handle migration of **existing data** where multiple physical floors might currently all be recorded as `floor = 1`?

