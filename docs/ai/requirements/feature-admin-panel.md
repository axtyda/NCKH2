---

## phase: requirements
title: Admin Panel — Total Required Screens
description: Define all admin screens/pages needed for the parking lot management system and their backend dependencies
feature: admin-panel

# Requirements: Admin Panel

## Problem Statement

**What problem are we solving?**

- The parking lot management backend exposes many APIs (lots, zones, devices, users, sessions, etc.), but there is no consolidated specification of the **admin screens** required to operate the system end-to-end.
- Without a clear inventory of required screens and their backend mappings, frontend development is fragmented, stakeholders cannot validate completeness, and scope creep or missing features is likely.

**Who is affected?** Operations staff who manage parking lots, frontend developers building the Admin UI, and stakeholders who need to verify feature completeness.

**Current situation:** Backend APIs exist; frontend setup (Electron-based blank app) exists per [feature-frontend-setup](../../requirements/feature-frontend-setup.md). No single source of truth documents all required admin screens and their backend contracts.

## Goals & Objectives

**What do we want to achieve?**

- **Primary:** Document all 13 required admin screens/areas and their backend API mappings as the authoritative reference for Admin UI development.
- **Primary:** Ensure each screen has a defined backend contract (endpoints, flows) so implementation can proceed without ambiguity.
- **Secondary:** Identify optional vs required screens (e.g. Dashboard is optional).
- **Non-goals:** Implementation of the screens themselves (use `/execute-plan` for that). This doc is a requirements and planning artifact.

## User Stories & Use Cases

### 1. Login

- As an **admin**, I want to **log in with credentials** so that I can access protected admin functions.
- Backend: `POST /api/admins/login`

### 2. Dashboard (optional)

- As an **admin**, I want to **see an overview** (health, lots summary, occupancy, alerts) so that I can quickly assess system status.
- Backend: Health (`GET /`), lots (`GET /api/lots`), occupancy via lots/zones/slots, alerts (derived from sessions, devices, etc.)

### 3. Lots

- As an **admin**, I want to **list, create, edit, and delete lots** so that I can manage parking facilities.
- Backend: Lots CRUD (`/api/lots`)

### 4. Zones & Layout

- As an **admin**, I want to **manage zones and their layouts** (CRUD zones, edit zone layout, manage slots) so that I can organize parking spaces.
- Backend: Zones CRUD, zone layout (`PATCH .../layout`), slots (get/create/update)

### 5. Layout Templates

- As an **admin**, I want to **list, create, and get layout templates** so that I can reuse common layouts.
- Backend: `GET/POST /api/layout-templates`, `GET /api/layout-templates/:template_id`

### 6. Devices

- As an **admin**, I want to **manage IoT devices** (CRUD, pair, control, status, telemetry) so that I can configure sensors, gates, and controllers.
- Backend: Devices CRUD, pair, control, status, telemetry (`/api/devices`)

### 7. Kiosks

- As an **admin**, I want to **manage kiosks** (CRUD, manual override) so that I can configure entry/exit kiosks.
- Backend: Kiosks CRUD, `POST /api/kiosks/:kiosk_id/manual-override`

### 8. Users

- As an **admin**, I want to **manage users** (list, create, edit, delete, grant membership, assign RFID) so that I can control access and memberships.
- Backend: `/users` (CRUD), `POST /users/:uid/grant-membership`, `POST /users/:uid/assign-rfid`

### 9. Membership Plans

- As an **admin**, I want to **manage membership plans** (CRUD) so that I can define subscription tiers.
- Backend: `/api/memberships` (CRUD)

### 10. Rate / Pricing

- As an **admin**, I want to **manage non-member rates** (CRUD) so that I can set pricing for casual parkers.
- Backend: `/api/non-memberships` (CRUD)

### 11. Config / Settings

- As an **admin**, I want to **view and update system config** so that I can tune behavior (e.g. billing, CORS).
- Backend: `GET /api/config`, `PATCH /api/config`

### 12. System Log / Audit

- As an **admin**, I want to **view and manage audit logs** (list, create, get, update, delete) so that I can review and investigate changes.
- Backend: `/SystemLog` (CRUD + list: `createSystemLog`, `getAllSystemLog`, `getSystemLog/:id`, `updateSystemLog`, `deleteSystemLog`)

### 13. Sessions / Operations

- As an **admin**, I want to **list sessions, lookup by plate/RFID, view stale unpaid, and perform exit override** so that I can handle operational issues.
- Backend: `GET /api/sessions`, `GET /api/sessions/lookup-by-plate`, `GET /api/sessions/lookup-by-rfid`, `GET /api/sessions/stale-unpaid`, `POST /api/sessions/:session_id/exit-override`

## Success Criteria

**How will we know when we're done?**

- All 13 screens/areas are documented with their required backend endpoints and user flows.
- Design and planning docs exist (`feature-admin-panel` in design, planning, implementation, testing).
- PR/implementation readiness: when building Admin UI, developers can reference these docs for scope and API contracts.
- Dashboard is explicitly marked optional; other screens are required.

## Constraints & Assumptions

**What limitations do we need to work within?**

- **Technical:** Admin UI lives in `frontend/`; uses existing backend APIs. Auth via JWT from `POST /api/admins/login`. Must follow [Frontend Design System](../../design/frontend-design-system.md).
- **Business:** Dashboard can be deferred or simplified (optional). All other screens are required for full operational capability.
- **Assumptions:** Backend API shapes are stable; no new backend endpoints are required for minimal admin coverage (aggregation for Dashboard may use existing endpoints).

## Questions & Open Items

**What do we still need to clarify?**

- Whether the Dashboard needs dedicated backend endpoints (e.g. aggregates for occupancy summary, alerts) or can derive data from existing APIs.
- Exact SystemLog route base: `/SystemLog` vs `/api/system-log` (current backend uses `/SystemLog`).
- Whether "Rate / pricing" refers strictly to non-memberships or also includes membership plan pricing fields.

## Screen ↔ Backend Mapping (Summary)


| #   | Screen / Area         | Backend Used                                                                                              |
| --- | --------------------- | --------------------------------------------------------------------------------------------------------- |
| 1   | Login                 | `POST /api/admins/login`                                                                                  |
| 2   | Dashboard (optional)  | Health (`GET /`), lots summary, occupancy (lots/zones/slots), alerts                                      |
| 3   | Lots                  | Lots CRUD: `GET/POST/PUT/DELETE /api/lots`                                                                |
| 4   | Zones & layout        | Zones CRUD, zone layout, slots: `GET/POST/PUT/PATCH/DELETE` on `/api/lots/:lot_id/zones` and slots        |
| 5   | Layout templates      | `GET/POST /api/layout-templates`, `GET /api/layout-templates/:template_id`                                |
| 6   | Devices               | Devices CRUD, pair, control, status, telemetry: `/api/devices`                                            |
| 7   | Kiosks                | Kiosks CRUD, `POST /api/kiosks/:kiosk_id/manual-override`                                                 |
| 8   | Users                 | `/users` CRUD, `POST /users/:uid/grant-membership`, `POST /users/:uid/assign-rfid`                        |
| 9   | Membership plans      | `/api/memberships` CRUD                                                                                   |
| 10  | Rate / pricing        | `/api/non-memberships` CRUD                                                                               |
| 11  | Config / settings     | `GET /api/config`, `PATCH /api/config`                                                                    |
| 12  | System log / audit    | `/SystemLog/createSystemLog`, `getAllSystemLog`, `getSystemLog/:id`, `updateSystemLog`, `deleteSystemLog` |
| 13  | Sessions / operations | `GET /api/sessions`, `lookup-by-plate`, `lookup-by-rfid`, `stale-unpaid`, `POST .../exit-override`        |


