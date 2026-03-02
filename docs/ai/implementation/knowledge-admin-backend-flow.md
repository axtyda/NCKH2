# Knowledge: Admin Backend Flow

## Overview

This document captures the **high-level flow** from admin login through all admin-capable operations in the parking lot management backend. It answers: *from admin login, what can he do?*

- **Entry point:** `POST /api/admins/login` → JWT → subsequent admin API calls
- **Authentication:** JWT with `{ sub: admin_id, role: "admin" }`, 1-hour expiry
- **Authorization:** Routes use `authenticate` (any valid JWT) or `requireAdmin` (admin role only)
- **Security:** Rate-limited login, bcrypt passwords, audit logging for admin mutations

---

## Implementation Details

### Admin Login Flow

1. **Request:** `POST /api/admins/login`
   - Body: `{ user_name: string }` **or** `{ email: string }` + `{ password: string }`
   - Rate-limited (config: `admin_login_rate_limit_max` per `admin_login_rate_limit_window_ms`; default 5 per 15 min)

2. **Processing:**
   - Look up admin by `user_name` or `profile.email`
   - Compare password with `bcrypt.compare` (stored hash from Admin model)
   - Return 401 if credentials invalid

3. **Response:** `{ success: true, data: { ...admin, token: "<JWT>" } }`
   - JWT payload: `{ sub: admin.admin_id, role: "admin" }`
   - Expires in 1h (HS256)
   - Client stores token; sends `Authorization: Bearer <token>` on subsequent requests

4. **First admin:** No auth for create; first admin must be seeded via `node scripts/seedAdmin.js` (default `admin`/`admin123`).

### Admin Capabilities (Post-Login)

After login, the admin receives a JWT and can call the following APIs. Routes are protected by `authUnlessAdminLogin` (admins) or `authenticate` + `requireAdmin` (other routes).

| Domain | Endpoint(s) | Admin actions |
|--------|-------------|----------------|
| **Admins** | `POST /api/admins`, `GET /api/admins`, `GET /api/admins/:id`, `PUT /api/admins/:id`, `DELETE /api/admins/:id` | Create, list, get, update, delete admins |
| **System logs** | `/SystemLog/*` | Create, get all, get by id, update, delete system logs |
| **Config** | `GET /api/config`, `PATCH /api/config` | Read and update runtime config (rate limits, billing, session mode, etc.) |
| **Users** | `POST /users`, `POST /users/:uid/grant-membership`, `POST /users/:uid/assign-rfid`, `PUT /users/:uid`, `DELETE /users/:uid` | Create user, grant membership, assign RFID, update, delete |
| **Lots** | `POST /api/lots`, `PUT /api/lots/:lot_id`, `DELETE /api/lots/:lot_id` | Create, update, delete lots |
| **Zones** | `POST /api/lots/:lot_id/zones`, `PUT /api/lots/:lot_id/zones/:zone_id`, `PATCH /api/lots/:lot_id/zones/:zone_id/layout`, `DELETE /api/lots/:lot_id/zones/:zone_id` | Create, update layout, delete zones |
| **Slots** | `POST /api/lots/:lot_id/zones/:zone_id/slots` | Create slots standalone |
| **Devices** | `POST /api/devices`, `PUT /api/devices/:device_id`, `DELETE /api/devices/:device_id`, `POST /api/devices/:device_id/pair` | Create, update, delete, pair device to target |
| **Sessions** | `POST /api/sessions/entry`, `POST /api/sessions/guest-entry`, `POST /api/sessions/:session_id/exit-override` | Entry, guest entry, exit override (force complete without payment) |

### Read Operations (Authenticated)

Any authenticated user (including admin) can use these; admin has full read access:

- **Lots:** `GET /api/lots`, `GET /api/lots/:lot_id`
- **Zones / slots:** `GET /api/lots/:lot_id/zones`, `GET /api/lots/:lot_id/zones/:zone_id`, `GET /api/lots/:lot_id/zones/:zone_id/slots`
- **Devices:** `GET /api/devices`, `GET /api/devices/:device_id`, control, status, telemetry
- **Users:** `GET /users`, `GET /users/:uid`
- **Memberships / non-memberships:** full CRUD (authenticated)
- **Layout templates:** full CRUD (authenticated)
- **Kiosks:** full CRUD (authenticated)
- **Sessions:** list, lookup, bill, payment, complete
- **Guidance:** available slots, assign slot, route

### Audit Logging

Admin mutations (create/update/delete on admin, user, lot, zone, slot, device, membership, config, session) are recorded to `SystemLog` via `lib/auditLog.js`. Sensitive keys (password, token, secret, etc.) are redacted.

---

## Dependencies

| Layer | Dependencies |
|-------|--------------|
| **Login** | Admin model, bcrypt, jsonwebtoken, configService (jwt_secret), rateLimitAdminLogin |
| **Auth middleware** | jsonwebtoken, configService (jwt_secret) |
| **Admin CRUD** | Admin model, auditLog |
| **Config** | ConfigController → configService, Config model, configSchema |
| **SystemLog** | SystemLogController → SystemLog model |
| **Users** | UserController → User model, auditLog (for mutations) |
| **Lots/Zones/Slots** | LotController, ZoneController → Lot model, lotHelpers, auditLog |
| **Devices** | DeviceController → Device model, auditLog |
| **Sessions** | SessionController → Session model, lotHelpers |

---

## Visual Diagrams

### Admin Login → Capabilities Flow

```mermaid
flowchart TB
  subgraph Login
    A[POST /api/admins/login] --> B{Rate limit OK?}
    B -->|No| C[429 Too many attempts]
    B -->|Yes| D[Find admin by user_name or email]
    D --> E{Valid credentials?}
    E -->|No| F[401 Invalid credentials]
    E -->|Yes| G[JWT: sub=admin_id, role=admin]
    G --> H[Response: token + admin data]
  end

  subgraph PostLogin [Admin Capabilities with JWT]
    H --> I[Authorization: Bearer token]
    I --> J[Admin CRUD]
    I --> K[System logs]
    I --> L[Config]
    I --> M[Users]
    I --> N[Lots/Zones/Slots]
    I --> O[Devices]
    I --> P[Sessions: entry, exit-override]
  end
```

### Route Protection Model

```mermaid
flowchart LR
  subgraph Public
    P[POST /api/admins/login]
  end

  subgraph AuthUnlessLogin [authUnlessAdminLogin]
    P
    A1[Admin CRUD]
  end

  subgraph AdminOnly [authenticate + requireAdmin]
    S[SystemLog]
    C[Config]
    U[Users: create/update/delete/grant/assign]
    L[Lots: create/update/delete]
    Z[Zones: create/update/delete/layout]
    SL[Slots: create]
    D[Devices: create/update/delete/pair]
    EX[Session exit-override]
  end

  subgraph Authenticated [authenticate only]
    R[Read: lots, zones, devices, users]
    MEM[Memberships CRUD]
    K[Kiosks CRUD]
    SES[Sessions: most ops]
  end
```

### Admin Actions by Domain

```mermaid
mindmap
  root((Admin))
    Admins
      Create admin
      List admins
      Get/Update/Delete admin
    System
      System logs CRUD
      Config GET/PATCH
    Users
      Create/Update/Delete user
      Grant membership
      Assign RFID
    Parking
      Lots create/update/delete
      Zones create/update/delete
      Slots create
    Devices
      Create/Update/Delete
      Pair to target
    Sessions
      Entry
      Guest entry
      Exit override
```

---

## Additional Insights

- **Role model:** Only admin login issues JWT with `role: "admin"`. Other roles (e.g. `kiosk`, `user`) may be issued by separate auth flows; admin is the only role obtained from `/api/admins/login`.
- **Shared admin/kiosk:** Session `entry` and `guest-entry` allow both `admin` and `kiosk` roles (`requireRole(['admin','kiosk'])`). `exit-override` is admin-only.
- **Admin update password:** Uses `findOne` → whitelist fields → `save()` so Admin `pre('save')` bcrypt hook hashes the password.
- **Token expiry:** 1h; client should refresh via re-login. No refresh token implemented.
- **Risks:** Ensure `JWT_SECRET` is set and not exposed; monitor rate limit effectiveness.

---

## Metadata

| Field | Value |
|-------|-------|
| **Analysis date** | 2026-03-02 |
| **Entry point** | Admin login and admin-capable API flow |
| **Primary files** | adminController.js, admins.js, auth.js, server.js |
| **Depth** | 2 (routes → controllers → models/middleware) |
| **Files touched** | routes/admins.js, controllers/adminController.js, models/Admin.js, middleware/auth.js, middleware/rateLimitAdminLogin.js, server.js, lib/auditLog.js |

---

## Next Steps

- **Deeper dives:** Session exit-override behavior; Config PATCH response (`requires_restart`, `requires_auth_reconfirm`); audit log schema and redaction.
- **Frontend:** See `docs/ai/implementation/api-handoff.md` for API contracts usable by admin panel UI.
- **Commit:** Add and commit `docs/ai/implementation/knowledge-admin-backend-flow.md` to the repo.
