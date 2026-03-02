---
phase: implementation
title: Admin Panel — Implementation Guide
description: Technical implementation notes for the 13 admin screens
feature: admin-panel
---

# Implementation: Admin Panel

## Development Setup
**How do we get started?**

- Prerequisites: Node.js, npm, backend running (e.g. `http://localhost:3000` or configured port).
- Frontend: `frontend/` directory; run via `npm run start` or equivalent (see [feature-frontend-setup](feature-frontend-setup.md)).
- **First admin:** Run `node scripts/seedAdmin.js` from `backend/` to create a test admin for login.
- API base URL: configurable via env or config; default `http://localhost:3000` for dev.

## Code Structure
**How is the code organized?**

Suggested structure under `frontend/src/`:

```
frontend/src/
├── api/           # API client, auth header injection
├── contexts/      # AuthContext
├── components/   # Shared (Layout, Table, Form, etc.)
├── pages/        # Admin screens
│   ├── Login/
│   ├── Dashboard/
│   ├── Lots/
│   ├── Zones/
│   ├── LayoutTemplates/
│   ├── Devices/
│   ├── Kiosks/
│   ├── Users/
│   ├── Memberships/
│   ├── Rates/
│   ├── Config/
│   ├── SystemLog/
│   └── Sessions/
└── design-tokens.css
```

## Implementation Notes
**Key technical details to remember:**

### Authentication
- `POST /api/admins/login` with `{ username, password }`; returns JWT.
- Store token (e.g. `localStorage` or secure storage); send `Authorization: Bearer <token>` on all requests.
- On 401: clear token, redirect to `/admin/login`.

### API Path Differences
- **Users:** Base path `/users`, not `/api/users` (server mounts at `/users`).
- **System log:** Base path `/SystemLog`; routes: `createSystemLog`, `getAllSystemLog`, `getSystemLog/:id`, `updateSystemLog`, `deleteSystemLog`.

### Key Endpoints by Screen

| Screen | Primary endpoints |
|--------|-------------------|
| Login | `POST /api/admins/login` |
| Lots | `GET/POST/PUT/DELETE /api/lots` |
| Zones | `GET/POST/PUT/DELETE /api/lots/:lot_id/zones`, `PATCH .../layout`, slots `GET/POST/PATCH` |
| Layout templates | `GET/POST /api/layout-templates`, `GET /api/layout-templates/:id` |
| Devices | CRUD + `pair`, `control`, `status`, `telemetry` on `/api/devices` |
| Kiosks | CRUD + `manual-override` on `/api/kiosks` |
| Users | CRUD on `/users`; `POST /users/:uid/grant-membership`, `POST /users/:uid/assign-rfid` |
| Memberships | CRUD `/api/memberships` |
| Non-memberships | CRUD `/api/non-memberships` |
| Config | `GET/PATCH /api/config` (schema in `backend/lib/configSchema.js`) |
| System log | `/SystemLog/createSystemLog`, `getAllSystemLog`, `getSystemLog/:id`, etc. |
| Sessions | `GET /api/sessions`, `lookup-by-plate`, `lookup-by-rfid`, `stale-unpaid`, `POST .../exit-override` |

### Users & RFID
- Users API allowlist: no `membership_plan` or `rfid_cards` on create/update. Use admin-only `grant-membership` and `assign-rfid`. See [feature-users-membership-rfid](feature-users-membership-rfid.md).

### Design System
- Use **Phosphor icons** (`@phosphor-icons/react`), typography (Public Sans, Barlow), grid tokens from `design-tokens.css`. See [frontend-design-system](../design/frontend-design-system.md).

## Integration Points
**How do pieces connect?**

- Backend: REST over HTTP; CORS configured for frontend origin.
- Config: `configService` in backend; keys and types in `configSchema.js`. PATCH response may include `requires_restart`, `requires_auth_reconfirm`.
- System log: MongoDB `SystemLog` collection; admin-only.

## Error Handling
**How do we handle failures?**

- Network errors: show toast or inline message; retry for transient failures if appropriate.
- 401: clear auth, redirect to login.
- 4xx: display server message when provided.
- Validation: client-side validate where possible; backend returns 400 with message.

## Performance Considerations
**How do we keep it fast?**

- Paginate list endpoints (sessions, lots, users, system log) where supported.
- Lazy-load routes where feasible.
- Dashboard: avoid many sequential calls; batch or use a summary endpoint if added later.

## Security Notes
**What security measures are in place?**

- JWT for admin auth; do not expose token in URLs or logs.
- Credentials in login form; use HTTPS in production.
- All admin endpoints require `requireAdmin` or equivalent on backend.
