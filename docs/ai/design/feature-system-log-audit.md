---
phase: design
title: System Design & Architecture
description: Server-side audit logging for admin actions
feature: system-log-audit
---

# Design: System Log Audit (Server-Side)

## Architecture Overview
**What is the high-level system structure?**

- Admin clients call existing REST endpoints (users, lots, zones, devices, admins, config, sessions, etc.). On success, the controller (or a shared helper) creates a SystemLog document. No new endpoints for audit; the existing `POST /SystemLog/createSystemLog` remains for backward compatibility or manual entries.

```mermaid
graph LR
  Client -->|JWT| API[Express API]
  API --> Auth[authenticate + requireAdmin]
  Auth --> Controller[Admin Controller]
  Controller --> DB[(MongoDB)]
  Controller -->|on success| Audit[auditLog helper]
  Audit --> DB
```
*(Audit writes to SystemLog collection in the same MongoDB.)*

- **Key components:** (1) Existing admin controllers and routes. (2) New or extended **audit helper** (e.g. `lib/auditLog.js` or `services/auditLog.js`) that accepts `(req, type, target, oldValue, newValue)` and creates a SystemLog document. (3) Existing SystemLog model and collection.
- **Technology:** Reuses existing stack: Node.js, Express, MongoDB. No new libraries; the audit helper is a small local module.

## Data Models
**What data do we need to manage?**

- **SystemLog** (existing): `admin_id`, `ip`, `action.type` (create | update | delete), `action.target`, `action.oldValue`, `action.newValue`, `createdAt`. No change required for minimal implementation.
- **Optional:** Add an enum for `action.target` in the schema: e.g. `user`, `lot`, `zone`, `slot`, `device`, `admin`, `membership`, `config`, `session` to enforce and query consistently.

**Payload rules for oldValue / newValue:**

| Action  | oldValue       | newValue |
|---------|----------------|----------|
| create  | `null`         | Summary of created resource (no secrets). |
| update  | Previous state of changed fields only (redact passwords/tokens). | New state of those fields. |
| delete  | Minimal identity (e.g. id + key fields). | `null` |

Sensitive fields (passwords, tokens, API keys) must never be written to SystemLog.

**Data flow:** Controller performs mutation → on success, calls `auditLog.record` with old/new → helper redacts → `SystemLog.create` → normal response returned.

## API Design
**How do components communicate?**

- **Internal:** Controllers call an audit helper after a successful mutation, e.g. `auditLog.record(req, 'update', 'user', oldDoc, newDoc)`. The helper reads `req.user` (admin_id/sub) and `req.ip`, normalizes/redacts old/new, and calls `SystemLog.create(...)`. If `req.user` is missing (e.g. route not behind auth), use `admin_id: 'unknown'` and log a warning, or skip creating the entry.
- **External:** No new public API. Existing `GET /SystemLog/getAllSystemLog`, `GET /SystemLog/getSystemLog/:id` continue to return logs; new entries will appear there. Optional: document that server-side logging is the source of truth for the listed targets.

## Component Breakdown
**What are the major building blocks?**

- **Backend:** New module `lib/auditLog.js` (or `services/auditLog.js`): `record(req, type, target, oldValue, newValue)`. It may use a allowlist of targets if we add an enum. Redaction of sensitive fields (e.g. `password`, `token`) can live in the helper or in a small redaction map per target.
- **Controllers:** UserController, LotController, ZoneController, DeviceController, adminController, membership-related controllers, config controller (if any), SessionController (exit-override / manual completion). Each admin mutation that matches the policy will call the audit helper after success.
- **Model:** SystemLog model unchanged for V1; optional schema change to add `action.target` enum.

## Design Decisions
**Why did we choose this approach?**

- **Server-side logging:** Ensures one consistent policy regardless of client; avoids missing logs when frontend forgets to call the API; simplifies future clients (Postman, scripts, other UIs).
- **Best-effort audit:** If `SystemLog.create` fails, we log the error and do not fail the main request (audit must not block business operations).
- **Reuse SystemLog:** No new collection or API; keeps audit in one place and reuses existing admin-only read/delete behavior.
- **Optional target enum:** Improves queryability and prevents typos; can be added in the same or a follow-up task.
- **Alternatives considered:** (1) Client-side logging — rejected (inconsistent, easy to omit). (2) Global middleware — harder to obtain old/new and controller-specific context. (3) DB triggers — limited in MongoDB, no request context. Chosen: controller callback after successful mutation.

## Non-Functional Requirements
**How should the system perform?**

- **Performance:** Audit write should add minimal latency (single insert; can be awaited in try/catch so main response is not delayed by log failure).
- **Scalability:** SystemLog growth and retention deferred. For follow-up: indexes on `createdAt`, `action.target`, `admin_id` for list/filter; TTL or archival policy.
- **Security:** admin_id and ip are taken from the request (JWT and connection), not from client-supplied body, so they cannot be spoofed for these server-generated entries. Sensitive data must not appear in oldValue/newValue. Audited mutations (user, lot, device CRUD) use `requireAdmin` on routes; grantMembership, assignRfid, pairDeviceToTarget are admin-only and wired to audit.
- **Reliability:** Log creation failure is logged (e.g. via existing `logger.error`) and does not return 5xx to the client for the main operation.
