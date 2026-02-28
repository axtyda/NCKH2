---
phase: implementation
title: Implementation Guide
description: Server-side audit logging for admin actions — patterns and entry points
feature: system-log-audit
---

# Implementation: System Log Audit (Server-Side)

## Development Setup
**How do we get started?**

- No new env vars required. Existing SystemLog model and MongoDB connection are used. Ensure admin routes use `authenticate` and `requireAdmin` so `req.user` and `req.ip` are available.
- **First step:** Implement `lib/auditLog.js` (or `services/auditLog.js`) and wire it into one controller (e.g. User or Lot) as the pattern; then replicate for other in-scope controllers.

## Code Structure
**How is the code organized?**

- **New module:** `backend/lib/auditLog.js` (or `backend/services/auditLog.js`) — exports `record(req, type, target, oldValue, newValue)`. Uses `SystemLog` model; reads `req.user` (e.g. `req.user.admin_id` or `req.user.sub`), `req.ip`; redacts sensitive keys before storing.
- **Controllers to touch:** UserController, LotController, ZoneController, DeviceController, adminController, membership controllers, config service/controller (if config is patched via API), SessionController (exit-override / manual completion). See planning doc for full list.
- **Existing:** `backend/models/SystemLog.js`, `backend/controllers/SystemLogController.js`, `backend/routes/SystemLogRoute.js` — unchanged for V1 except optional schema enum for `action.target`.

## Implementation Notes
**Key technical details to remember:**

### auditLog.record contract
- **Parameters:** `req` (Express request with `user`, `ip`), `type` ('create' | 'update' | 'delete'), `target` (string, e.g. 'user', 'lot'), `oldValue` (object or null), `newValue` (object or null).
- **Behavior:** Build payload with redaction (strip `password`, `token`, `secret`, etc.). Call `SystemLog.create({ admin_id, ip, action: { type, target, oldValue, newValue } })`. Wrap in try/catch; on error, call `logger.error` and do not rethrow (best-effort audit).
- **Redaction:** Either a global list of keys to remove (e.g. `['password', 'token', 'jwt', 'apiKey', 'secret']`) or a per-target map. Prefer stripping in the helper so controllers pass plain docs.

### Where to call record
- After successful create: `auditLog.record(req, 'create', 'user', null, sanitizedNewDoc)`.
- After successful update: capture previous state (e.g. from `findById` before `findByIdAndUpdate` or from doc before `save()`), then `auditLog.record(req, 'update', 'user', sanitizedOld, sanitizedNew)`.
- After successful delete: `auditLog.record(req, 'delete', 'user', sanitizedOldDoc, null)`.
- Use the same pattern for lot, zone, slot, device, admin, membership, config, session (with target `session` for overrides).

### Optional: target enum
- In `SystemLog.js` schema, set `action.target` to `enum: ['user', 'lot', 'zone', 'slot', 'device', 'admin', 'membership', 'config', 'session']` if consistency and querying are desired. Then validate in `auditLog.record` or let Mongoose validate on create.

## Integration Points
**How do pieces connect?**

- Controllers require the audit helper and call it after a successful mutation. Existing SystemLog list/get/update/delete APIs continue to serve stored entries (including those created by the new server-side flow).

## Route Authorization (requireAdmin)

To align with "admin-initiated mutations" (requirements), the following routes use `requireAdmin` (in addition to `authenticate`):

| Route file | Admin-only handlers |
|------------|---------------------|
| `routes/users.js` | `createUser`, `updateUserByUID`, `deleteUserByUID`, `grant-membership`, `assign-rfid` |
| `routes/LotRoutes.js` | `createLot`, `updateLot`, `deleteLot` |
| `routes/deviceRoutes.js` | `createDevice`, `updateDevice`, `deleteDevice`, `pairDeviceToTarget` |
| `routes/zoneRoutes.js` | `createSlotStandalone`, `updateZoneLayout` (createZone, updateZone, deleteZone, updateSlot remain authenticate-only) |

## Entry Points (audit wiring)

| Controller | Handler | Target | Notes |
|------------|---------|--------|-------|
| UserController | createUser, updateUserByUID, deleteUserByUID | user | |
| UserController | grantMembership, assignRfid | user | Admin-only; mutate user's membership/RFID |
| LotController | createLot, updateLot, deleteLot | lot | deleteLot = archive |
| ZoneController | createZone, updateZone, updateZoneLayout, deleteZone | zone | |
| ZoneController | createSlotStandalone, updateSlot | slot | |
| DeviceController | createDevice, updateDevice, deleteDevice | device | |
| DeviceController | pairDeviceToTarget | device | type 'create' if upsert created, 'update' if existed |
| adminController | createAdmin, updateAdmin, deleteAdmin | admin | |
| MembershipController | createMembership, updateMembership, deleteMembership | membership | |
| ConfigController | patchConfig | config | Sensitive keys masked via maskSensitiveConfig |
| SessionController | exitOverride | session | Minimal payload: session_id, status |

## Error Handling
**How do we handle failures?**

- Audit write failures: log with `logger.error` (requestId, target, type, error message); do not set `res.status(500)` or throw for the main request. The business operation already succeeded.

## Security Notes
**What security measures are in place?**

- admin_id and ip are taken from the server (req.user, req.ip), not from request body, for server-generated entries. Never store passwords, tokens, or API keys in oldValue/newValue; redact in the helper before calling SystemLog.create.
