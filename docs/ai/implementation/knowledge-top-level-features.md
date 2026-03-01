---
phase: implementation
title: Top-Level Features Overview
description: High-level map of API domains and documented features for the parking lot system
---

# Top-Level Features Overview

This document gives a broad map of the system’s top-level features and where to read more. Use it to choose an entry point for capture-knowledge or to onboard to the codebase.

## 1. Top-level API / domain areas

Defined by route groups in `backend/server.js`. All require `authenticate` unless noted.

| # | Feature | Base path | Auth | Notes |
|---|--------|-----------|------|--------|
| 1 | **System log** | `/SystemLog` | Admin | Create/get/update/delete system logs |
| 2 | **Memberships** | `/api/memberships` | JWT | Membership plans CRUD |
| 3 | **Non-memberships** | `/api/non-memberships` | JWT | Non-membership transactions CRUD |
| 4 | **Users** | `/users` | JWT | User CRUD (create/update/delete admin-only); `grant-membership`, `assign-rfid` admin-only; server-side audit |
| 5 | **Admins** | `/api/admins` | JWT (except login) | Admin CRUD; `POST /login` public |
| 6 | **Lots** | `/api/lots` | JWT | Lot CRUD (create/update/delete admin-only); server-side audit |
| 7 | **Zones** | `/api/lots/:lot_id/zones` | JWT | Zones, slots, layout, occupancy (nested under zones) |
| 8 | **Layout templates** | `/api/layout-templates` | JWT | Layout template CRUD |
| 9 | **Devices (IoT)** | `/api/devices` | JWT | Device CRUD, pair (admin-only); control, telemetry; server-side audit |
| 10 | **Kiosks** | `/api/kiosks` | JWT | Kiosk CRUD; scan-rfid, available-slots, manual-override |
| 11 | **Guidance** | `/api/guidance` | JWT | Available slots, assign slot, route |
| 12 | **Sessions** | `/api/sessions` | JWT + rate limit | Entry/exit, bills, payment, complete, lookup, etc. |
| 13 | **Config** | `/api/config` | JWT | App config (e.g. billing, session behavior) |
| 14 | **Payments** | `/api/payments` | Mixed | SePay checkout, webhook; some routes unauthenticated |

```mermaid
flowchart LR
  subgraph API["Top-level API areas"]
    A[System log]
    B[Memberships]
    C[Non-memberships]
    D[Users]
    E[Admins]
    F[Lots]
    G[Zones/Slots]
    H[Layout templates]
    I[Devices]
    J[Kiosks]
    K[Guidance]
    L[Sessions]
    M[Config]
    N[Payments]
  end
  F --> G
  G --> occupancy[Occupancy]
  L --> N
```

## 2. Documented feature modules (`docs/ai/`)

Feature names used in requirements/design/planning/implementation/testing docs. Good entry points for capture-knowledge or deep dives.

| Feature | Summary |
|--------|---------|
| **Session completion mode** | How sessions are completed (payment vs override, completion flow) |
| **Users, membership, RFID** | User API, grant-membership, assign-rfid, RFID uniqueness |
| **Layout / road placement** | Zone layout and road placement rules |
| **Payment API for session** | Session payment flow and SePay integration |
| **Lookup by RFID (session exit)** | Exit flow using RFID lookup |
| **Create slot standalone** | Creating slots independently of zone creation |
| **Floor logic for zone** | Floor/level logic per zone |
| **Occupancy MQTT integration** | Occupancy reporting and MQTT |
| **Session controller (gaps)** | Session controller coverage and known gaps |
| **System log audit** | Server-side audit logging: audit helper (`lib/auditLog.js`), wiring (user, lot, zone, slot, device, admin, membership, config, session exit-override); requireAdmin on user/lot/device CRUD; grantMembership, assignRfid, pairDeviceToTarget wired |
| **Guidance improvements** | Atomic assign-slot (reservation), shared available-slots logic, integration tests; see `docs/ai/requirements/feature-guidance-improvements.md` |
| **Scalability medium-term phase 1** | Room-based `slot_occupancy` emit, SlotOccupancyHistory TTL, DeviceTelemetry sampling; see `docs/ai/requirements/feature-scalability-medium-term-phase1.md` |
| **Scalability medium-term phase 2** | MQTT queue + batch occupancy, Lot/slot caching (Redis), read replica support; see `docs/ai/requirements/feature-scalability-medium-term-phase2.md` |

## 3. Existing knowledge docs (deep dives)

| Doc | Scope |
|-----|--------|
| [knowledge-session.md](knowledge-session.md) | Session module: entry (unified/guest), exit, billing, completion mode |
| [knowledge-session-controller.md](knowledge-session-controller.md) | SessionController handlers, route order, core logic |
| [knowledge-iot-devices-mqtt.md](knowledge-iot-devices-mqtt.md) | IoT devices, MQTT topics, Device model, pairing, control |
| [knowledge-lot-zone-slots.md](knowledge-lot-zone-slots.md) | Lots, zones, slots (if present) |
| [knowledge-zone-controller.md](knowledge-zone-controller.md) | Zone controller (if present) |
| [knowledge-backend.md](knowledge-backend.md) | Backend overview and setup |

## 4. Route → file mapping (backend)

| Base path | Route file |
|-----------|------------|
| `/SystemLog` | `routes/SystemLogRoute.js` |
| `/api/memberships` | `routes/membershipRoutes.js` |
| `/api/non-memberships` | `routes/nonMembershipRoutes.js` |
| `/users` | `routes/users.js` |
| `/api/admins` | `routes/admins.js` |
| `/api/lots` | `routes/LotRoutes.js` |
| `/api/lots/:lot_id/zones` | `routes/zoneRoutes.js` (+ `occupancyRoutes.js` under slots) |
| `/api/layout-templates` | `routes/layoutTemplateRoutes.js` |
| `/api/devices` | `routes/deviceRoutes.js` |
| `/api/kiosks` | `routes/kioskRoutes.js` |
| `/api/guidance` | `routes/guidanceRoutes.js` |
| `/api/sessions` | `routes/SessionRoutes.js` |
| `/api/config` | `routes/configRoutes.js` |
| `/api/payments` | `routes/paymentRoutes.js` |

## Metadata

- **Analysis date:** 2025-02-28  
- **Source:** `backend/server.js`, `docs/ai/` feature docs, implementation README  
- **Purpose:** Broad entry-point map for capture-knowledge and onboarding  
