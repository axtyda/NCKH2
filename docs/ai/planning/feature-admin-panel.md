---
phase: planning
title: Admin Panel — Task Breakdown & Implementation Order
description: Task breakdown for implementing all 13 admin screens
feature: admin-panel
---

# Planning: Admin Panel

## Milestones
**What are the major checkpoints?**

- [ ] **M1: Auth & Shell** — Login working, app shell (layout, routing, auth guard), first navigable screens.
- [ ] **M2: Core CRUD** — Lots, Zones & layout, Layout templates, Devices, Kiosks.
- [ ] **M3: Users & Billing** — Users, Membership plans, Rate/pricing.
- [ ] **M4: Operations & Config** — Config/settings, System log, Sessions/operations.
- [ ] **M5: Dashboard (optional)** — Dashboard with health, lots summary, occupancy, alerts.

## Task Breakdown
**What specific work needs to be done?**

### Phase 1: Foundation (Auth & Shell)
- [ ] **1.1** Login screen: form, `POST /api/admins/login`, JWT storage, redirect.
- [ ] **1.2** App shell: sidebar navigation, header, content area, route guards.
- [ ] **1.3** Auth context/provider: token, logout, 401 handling.
- [ ] **1.4** API client: base URL, `Authorization` header, error handling.

### Phase 2: Core CRUD Screens
- [ ] **2.1** Lots: list (GET /api/lots), create, edit, delete.
- [ ] **2.2** Zones & layout: zones list, zone CRUD, zone layout editor, slots (get/create/update).
- [ ] **2.3** Layout templates: list, create, get by ID.
- [ ] **2.4** Devices: list, CRUD, pair, control, status, telemetry.
- [ ] **2.5** Kiosks: list, CRUD, manual override.

### Phase 3: Users & Billing
- [ ] **3.1** Users: list, create, edit, delete, grant membership, assign RFID.
- [ ] **3.2** Membership plans: list, create, edit, delete.
- [ ] **3.3** Rate/pricing: list, create, edit, delete (non-memberships).

### Phase 4: Operations & Config
- [ ] **4.1** Config/settings: GET config, form (schema-driven), PATCH on save.
- [ ] **4.2** System log: list (paginated), detail, CRUD (create/update/delete per API).
- [ ] **4.3** Sessions: list, lookup by plate, lookup by RFID, stale unpaid list, exit override.

### Phase 5: Dashboard (Optional)
- [ ] **5.1** Dashboard: health status, lots summary, occupancy overview, alerts (derived or placeholder).

## Dependencies
**What needs to happen in what order?**

- **1.1–1.4** must complete before any protected screen.
- **2.1** Lots is needed for Zones (lot_id); Zones is needed for layout/slots.
- **2.3** Layout templates can run in parallel with Zones.
- **3.x** Users/Memberships/Rates can run in parallel after Phase 2.
- **4.x** Config, System log, Sessions can run in parallel.
- **5.x** Dashboard can be last; depends on understanding of lots, occupancy, sessions.

## Timeline & Estimates
**When will things be done?**

| Phase | Effort (relative) | Notes |
|-------|-------------------|-------|
| Phase 1 | 1–2 days | Auth + shell is critical path |
| Phase 2 | 3–5 days | Zones/layout editor may be most complex |
| Phase 3 | 2–3 days | Users + grant/assign RFID needs care |
| Phase 4 | 2–3 days | Config schema integration may need discovery |
| Phase 5 | 1–2 days | Optional; can be minimal |

**Total:** ~10–15 days for full admin panel (excluding Dashboard: ~8–12 days).

## Risks & Mitigation
**What could go wrong?**

| Risk | Mitigation |
|------|-------------|
| Config schema unknown or complex | Read `backend/lib/configSchema.js`; document key groups; start with GET-only view |
| Zone layout editor UX complexity | Use simple grid first; enhance later |
| SystemLog route naming (createSystemLog vs REST) | Document exact paths; create API adapter layer |
| Dashboard aggregation N+1 | Batch requests; consider backend summary endpoint if needed |

## Resources Needed
**What do we need to succeed?**

- [API handoff](../implementation/api-handoff.md) or equivalent for endpoint contracts.
- [Frontend Design System](../design/frontend-design-system.md) for UI consistency.
- Postman collections (`backend/postman/`) for manual API verification.
- Backend running (e.g. `node server.js` from `backend/`); seeded admin from `scripts/seedAdmin.js`.
