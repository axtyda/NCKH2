---
phase: design
title: System Design & Architecture - Create Slot Standalone
description: Define the technical architecture, components, and data models for standalone slot creation
---

# System Design & Architecture — Create Slot Standalone

## Architecture Overview
**What is the high-level system structure?**

```mermaid
graph TD
  AdminUI[Admin UI / Layout Editor] -->|HTTPS / JSON| API[Backend API]
  API --> Auth[Auth Middleware]
  API --> SlotController[Slot / Zone Controller]
  SlotController --> LotHelpers[Lot & Zone Helpers]
  SlotController --> Models[(Lot / Zone / Slot Models)]
  Models --> DB[(Database)]
```

- **Admin UI / Layout Editor**: Provides an interface (current or future) where admins can invoke standalone slot creation and specify zone + position.
- **Backend API**: Exposes a **slot creation endpoint** that accepts validated data and enforces business rules.
- **Auth Middleware**: Ensures only **admin users** can call the slot creation API.
- **Slot / Zone Controller**: Handles request validation, calls helper functions and models to create slots, and returns consistent responses.
- **Lot & Zone Helpers**: Encapsulate shared logic around floor rules, capacity, and constraints when adding a slot to a zone. Per-zone capacity is enforced by the **count of slots in that zone**, bounded by the lot’s overall capacity.
- **Lot / Zone / Slot Models**: Persist the new slot, including its association to a zone and any layout-related metadata.

**Technology stack choices and rationale**

- Reuse the existing **Node.js/Express backend** patterns already used in this project.
- Reuse existing **models and helpers** for lot/zone/slot to avoid duplicating business logic.
- Use the current **auth middleware and role-based checks** to restrict slot creation to admins.

## Data Models
**What data do we need to manage?**

- **Slot entity**
  - Existing properties (e.g., `id`, `lotId`, `zoneId`, `status`, `type`, etc.).
  - New/extended properties for **grid-based placement**:
    - `positionX`, `positionY` (numeric coordinates within the zone).
  - Optional metadata for UI (e.g., `label`, `color`, `orientation`), if consistent with current model patterns.

- **Relationships**
  - `Zone` **1–N** `Slot`: each slot belongs to exactly one zone.
  - `Lot` **1–N** `Zone`: existing structure reused.
  - **Zone immutability**: Once a slot is created, its `zoneId` cannot be changed; re-assignment to another zone is out of scope for this feature.

**Data flow between components**

- Admin UI sends **create-slot request** → Backend API parses and validates.
- Controller calls **helpers** to:
  - Check that the target zone exists and is active.
  - Enforce **capacity**: current slot count in the zone must not exceed the lot’s capacity (per-zone capacity = slot count bounded by lot capacity).
  - Enforce **floor rules** (if applicable).
  - Validate proposed **grid position** does not conflict with existing slots (no duplicate x,y in the same zone).
- If valid, controller calls model methods to **persist the new slot** and returns the created slot record.

## API Design
**How do components communicate?**

- **Endpoint**
  - Implemented as **`POST /api/lots/:lot_id/zones/:zone_id/slots`** (lot-scoped to match existing API and to enforce capacity via lot).
  - Design originally proposed `POST /api/zones/:zoneId/slots`; the deployed path includes `lot_id` for consistency with other zone/slot routes.
  - Creates **exactly one slot per request**; batch slot creation is out of scope for v1.
- **Request body (example)**
  - `name` / `label` (optional)
  - `type` (car, bike, etc. — aligned with existing types)
  - `position`: `{ x: number, y: number }` (grid coordinates within the zone)
  - Any other required slot metadata (as per existing model).
- **Response**
  - `201 Created` with the newly created slot resource (including `id`, `zoneId`, and layout fields).
  - Standard error responses:
    - `400 Bad Request` for invalid payload or position.
    - `403 Forbidden` if the user is not an admin.
    - `404 Not Found` if `zoneId` does not exist or is inactive.

**Authentication/authorization approach**

- Reuse existing **JWT/session-based auth**.
- Add an **admin-role check** in the route or controller layer for the slot-creation endpoint.

## Component Breakdown
**What are the major building blocks?**

- **Backend services/modules**
  - `SlotController` (or an extension of existing `ZoneController` / `LotController`) with:
    - `createSlotStandalone` handler (name to be aligned with existing naming conventions).
  - `lotHelpers` (or similar) extended with:
    - Helper(s) to validate zone capacity (slot count in zone vs lot capacity), floor rules, and grid placement conflicts (`validateSlotPlacement`, `canAddSlotToZone`, etc.).
  - `Lot`, `Zone`, `Slot` models:
    - Schema updates (if needed) for position/layout properties.
    - Static/instance methods to encapsulate slot creation logic where appropriate.

- **Frontend components (if/when implemented)**
  - A **simple admin form** to create slots standalone (minimal for now).
  - Future: a **drag-and-drop layout editor** consuming the same API.

## Design Decisions
**Why did we choose this approach?**

- **Reuse existing architecture**: Minimizes risk by keeping slot creation within current lot/zone patterns and models.
- **Zone-scoped endpoint**: `POST /zones/:zoneId/slots` makes the association explicit and keeps authorization and validation simpler.
- **Grid coordinates for position**: Use a single layout representation — `{ x, y }` grid coordinates within the zone — for base-building–style placement; no index-based or alternate coordinate systems in v1.
- **Single-slot per request**: The endpoint creates exactly one slot per call; batch creation is out of scope for v1.
- **Zone immutability**: A slot’s zone is fixed at creation; re-assignment to another zone is out of scope (and would be a separate capability if added later).

**Alternatives considered**

- A **lot-level endpoint** like `POST /lots/:lotId/slots` with zone ID in the body:
  - Rejected for v1 to keep URI reflecting the primary parent resource (zone).
- Handling slot creation only via **bulk layout editor** operations:
  - Rejected because we need a **clean, standalone API** that can be reused by multiple UIs and scripts.

**Patterns and principles applied**

- **Single responsibility** for the controller method: validate + orchestrate helpers + return result.
- **Encapsulation of business rules** inside helpers/models rather than scattering validations across controllers.

## Non-Functional Requirements
**How should the system perform?**

- **Performance targets**
  - Slot creation should complete in **well under 500ms** under normal load.
  - Slot placement checks should rely on **indexed queries** or efficient in-memory checks to avoid scanning entire lots.
- **Scalability considerations**
  - The design should support **many slots per zone** without significant degradation, by:
    - Using **indexes** on `zoneId` and any layout fields used in conflict checks.
    - Keeping per-request processing lightweight.
- **Security requirements**
  - Only **authenticated admin users** can access the endpoint.
  - Inputs (including coordinates and labels) must be **validated and sanitized** to prevent injection or malformed data.
- **Reliability/availability needs**
  - Slot creation should be **atomic**: either the slot is fully created with all constraints satisfied, or the operation fails with no partial data written.
  - Errors must be **logged** using the existing logging/monitoring patterns for traceability.

