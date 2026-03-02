---
phase: design
title: Admin Panel — Architecture & Component Design
description: Technical design for the 13 admin screens and their integration with the backend
feature: admin-panel
---

# Design: Admin Panel

## Key Design Documents

- **[Frontend Design System](frontend-design-system.md)** — Typography, grid, and color tokens. **All Admin UI must follow this.**

## Architecture Overview
**What is the high-level system structure?**

```mermaid
graph TD
    subgraph Admin Frontend
        Login[Login Screen]
        Dashboard[Dashboard - optional]
        Lots[Lots Screen]
        Zones[Zones & Layout]
        LayoutTemplates[Layout Templates]
        Devices[Devices]
        Kiosks[Kiosks]
        Users[Users]
        Memberships[Membership Plans]
        Rates[Rate / Pricing]
        Config[Config / Settings]
        SystemLog[System Log / Audit]
        Sessions[Sessions / Operations]
    end

    subgraph Backend API
        Auth[POST /api/admins/login]
        Health[GET / - Health]
        LotsAPI[/api/lots]
        ZonesAPI[/api/lots/:lot_id/zones]
        LayoutAPI[/api/layout-templates]
        DevicesAPI[/api/devices]
        KiosksAPI[/api/kiosks]
        UsersAPI[/users]
        MembershipsAPI[/api/memberships]
        NonMemAPI[/api/non-memberships]
        ConfigAPI[/api/config]
        LogAPI[/SystemLog]
        SessionsAPI[/api/sessions]
    end

    Login --> Auth
    Dashboard --> Health
    Dashboard --> LotsAPI
    Lots --> LotsAPI
    Zones --> LotsAPI
    Zones --> ZonesAPI
    LayoutTemplates --> LayoutAPI
    Devices --> DevicesAPI
    Kiosks --> KiosksAPI
    Users --> UsersAPI
    Memberships --> MembershipsAPI
    Rates --> NonMemAPI
    Config --> ConfigAPI
    SystemLog --> LogAPI
    Sessions --> SessionsAPI
```

- **Admin panel** is a single React app (within Electron) with route-based navigation.
- Each screen maps to one or more backend route groups. Auth (JWT) is required for all except Login.

## Data Models
**What data do we need to manage?**

Admin screens consume existing backend models; no new backend models required. Key entities:

| Entity | Key fields (admin-relevant) | Source |
|--------|-----------------------------|--------|
| Lot | lot_id, name, zones[], slots | Lot model |
| Zone | zone_id, layout, slots[] | Zone + Lot embedding |
| Slot | slot_id, isOccupied, status | Lot.zones[].slots |
| Device | device_id, role, status, telemetry | Device model |
| Kiosk | kiosk_id, lot_id, gate_id | Kiosk model |
| User | uid, email, membership_plan, rfid_cards | User model |
| Membership | id, name, rate, duration | Membership model |
| NonMembership | non_membership_id, rate logic | NonMembership model |
| Session | session_id, plate, rfid, status, bill | Session model |
| SystemLog | action, target, admin_id, ip | SystemLog model |
| Config | key-value (schema-driven) | configService |

## API Design
**How do components communicate?**

### Authentication
- `POST /api/admins/login` — body: `{ username, password }` → returns JWT.
- All other admin endpoints require `Authorization: Bearer <token>`.

### Per-Screen API Summary

| Screen | Key endpoints |
|--------|----------------|
| Login | `POST /api/admins/login` |
| Dashboard | `GET /`, `GET /api/lots`, lots/zones/slots for occupancy |
| Lots | `GET/POST/PUT/DELETE /api/lots`, `GET /api/lots/:lot_id` |
| Zones & layout | `GET/POST/PUT/DELETE /api/lots/:lot_id/zones`, `PATCH .../layout`, `GET/POST/PATCH .../slots` |
| Layout templates | `GET/POST /api/layout-templates`, `GET /api/layout-templates/:id` |
| Devices | CRUD `/api/devices`, `POST .../pair`, `POST .../control`, `GET .../status`, `POST .../telemetry` |
| Kiosks | CRUD `/api/kiosks`, `POST .../manual-override` |
| Users | `GET/POST/PUT/DELETE /users`, `POST /users/:uid/grant-membership`, `POST /users/:uid/assign-rfid` |
| Membership plans | CRUD `/api/memberships` |
| Rate / pricing | CRUD `/api/non-memberships` |
| Config | `GET /api/config`, `PATCH /api/config` |
| System log | `POST /SystemLog/createSystemLog`, `GET /SystemLog/getAllSystemLog`, `GET /SystemLog/getSystemLog/:id`, etc. |
| Sessions | `GET /api/sessions`, `GET .../lookup-by-plate`, `GET .../lookup-by-rfid`, `GET .../stale-unpaid`, `POST .../:id/exit-override` |

### Notes
- Users API base path is `/users`, not `/api/users`.
- System log base path is `/SystemLog`; routes use names like `createSystemLog`, `getAllSystemLog`.
- Config PATCH returns `requires_restart` / `requires_auth_reconfirm` flags.

## Component Breakdown
**What are the major building blocks?**

### Route structure
```
/admin/login
/admin                    → redirect to dashboard or lots
/admin/dashboard          (optional)
/admin/lots
/admin/lots/:lot_id/zones
/admin/layout-templates
/admin/devices
/admin/kiosks
/admin/users
/admin/memberships
/admin/rates
/admin/config
/admin/system-log
/admin/sessions
```

### Screen components
- **Login** — Form, JWT storage, redirect on success.
- **Dashboard** — Cards/widgets for health, lots count, occupancy summary, alerts (if derived).
- **Lots** — List + CRUD forms/modals.
- **Zones & layout** — Zone list, zone layout editor (grid), slot management.
- **Layout templates** — List + create + preview by ID.
- **Devices** — List + CRUD + pair/control/status/telemetry actions.
- **Kiosks** — List + CRUD + manual override action.
- **Users** — List + CRUD + grant membership + assign RFID.
- **Membership plans** — List + CRUD.
- **Rate / pricing** — List + CRUD for non-memberships.
- **Config** — Form driven by config schema; PATCH on save.
- **System log** — List (paginated) + detail view + CRUD if needed.
- **Sessions** — List + lookup (plate/RFID) + stale unpaid list + exit override action.

### Shared components
- Layout (sidebar, header, content area)
- Table/list components
- Form components
- Auth context/provider (JWT, logout)
- API client (base URL, auth header)

## Design Decisions
**Why did we choose this approach?**

- **Route-per-screen:** Clear separation; easy to add guards and lazy-loading.
- **Reuse existing API:** No backend changes for minimal admin coverage; faster delivery.
- **Dashboard optional:** Can ship core CRUD screens first; dashboard can aggregate from existing endpoints or get a dedicated summary API later.
- **Config schema-driven:** Backend has config schema; frontend can render forms from it to avoid hardcoding every key.

## Non-Functional Requirements
**How should the system perform?**

- **Performance:** List pages should paginate where supported (sessions, lots, users, system log). Dashboard should avoid N+1 calls; batch where possible.
- **Security:** All admin routes require JWT; credentials in cookies or secure storage per Electron best practices.
- **Reliability:** Graceful degradation when backend unavailable; clear error messages.
- **Accessibility:** Follow design system; WCAG 2.1 AA where feasible.
