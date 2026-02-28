---
phase: design
title: System Design & Architecture
description: Define the technical architecture, components, and data models
feature: runtime-config-backend
---

# System Design & Architecture — Runtime Config (Backend)

## Architecture Overview
**What is the high-level system structure?**

- A **config store** (e.g. single MongoDB document in a `configs` collection) holds **all** backend settings. Env (or app defaults) are used only as **fallback** when the store has no value for a key (e.g. first deploy or migration).
- A **config service** loads from env at startup for **restart-required** and **auth-reconfirm** keys (or reads them once from the store at startup), and for **immediate-effect** keys reads from the store with a short TTL cache. It exposes **effective config** to the rest of the backend. Every consumer uses this service instead of `process.env`.
- **Effect types** drive behavior:
  - **Immediate**: config service reads from store (cached); PATCH → invalidate cache → next read sees new value. No restart.
  - **Restart required**: value is read only at process startup (from store if available, else env). PATCH only updates the store; running process keeps using the value it had at startup until restart.
  - **Auth re-confirm required**: e.g. JWT_SECRET; read at startup only; after PATCH + restart, all existing tokens are invalid and users must log in again.
- **Admin API** (`GET /api/config`, `PATCH /api/config`): GET returns effective config with **sensitive values masked**; PATCH can update any key and may return `requires_restart` / `requires_auth_reconfirm` for updated keys. Both require admin auth.

```mermaid
graph TD
  Env[.env / defaults<br/>fallback only] --> ConfigService[Config Service]
  ConfigStore[(MongoDB<br/>config store - all keys)] --> ConfigService
  ConfigService -->|immediate keys<br/>cached TTL| SessionService[SessionService]
  ConfigService --> RateLimit[Rate limiters]
  ConfigService --> MQTT[MQTT service]
  ConfigService --> Pagination[Pagination]
  ConfigService -->|restart keys<br/>read at startup| ServerStart[Server startup]

  Admin[Admin client] -->|GET / PATCH| ConfigAPI[/api/config]
  ConfigAPI --> ConfigService
  ConfigAPI -->|invalidate cache on PATCH| ConfigService
  ConfigAPI -->|PATCH any key| ConfigStore
```

- Key components: **Config Service** (merge store + env fallback; cache for immediate keys; startup snapshot for restart/auth-reconfirm keys); **Config Store** (MongoDB, all keys); **Config API** (admin-only GET/PATCH, mask secrets in GET, return effect metadata on PATCH); **consumers** (all read from config service).

## Data Models
**What data do we need to manage?**

- **Config store** (single document or key-value structure in MongoDB).
  - Suggested collection: `configs` (or `appconfig`). Document shape: one doc (e.g. `_id: 'app'`) with **all** server-runtime setting keys; any key not present falls back to env (or app default).
  - **All** server-runtime settings are allowed in the store; each key has metadata (in code/schema) for **effect**: `immediate` | `restart_required` | `auth_reconfirm_required`. Script/seed-only vars (e.g. `SEED_*`, `BASE_URL`, `AUTH_HEADER`) are **not** stored in the config document and remain env-only for CLI and seed scripts.
- No changes to Session, User, Lot, or other domain models; only the config store.
- **Config schema** (single source of truth): implemented in `backend/lib/configSchema.js`. Every key has: **type** (number | string | boolean), **effect** (immediate | restart_required | auth_reconfirm_required), **sensitive** (boolean; if true, value is masked in GET response), optional **enum** (allowed values), and optional **default**. Used for validation on PATCH, merge order (store → env → default), and masking in GET. Script/seed-only vars (SEED_*, AUTH_HEADER, BASE_URL) are excluded from the schema and remain env-only.
- Data flow: **at startup**, config service loads the config doc (or uses env for missing keys) and keeps a **startup snapshot** for restart-required and auth-reconfirm keys (e.g. PORT, MONGODB_URI, JWT_SECRET). **At runtime**, for immediate-effect keys it reads from the store with TTL cache. On PATCH, backend updates the store; for immediate keys it invalidates cache; for restart/auth-reconfirm keys it only persists and optionally returns metadata so admin knows to restart / warn users to re-login.

## API Design
**How do components communicate?**

- **GET /api/config** (or **GET /api/admin/config**)
  - Returns **effective config for all keys**. **Sensitive keys** (JWT_SECRET, MONGODB_URI, SEPAY_* credentials, etc.) are **masked** in the response (e.g. value `"••••"` or `{ value_redacted: true }`). Optional: include per-key metadata such as `effect: "immediate" | "restart_required" | "auth_reconfirm_required"` so clients can show warnings.
  - Auth: admin only (`requireAdmin` or equivalent).
- **PATCH /api/config**
  - Body: partial object of **any** config keys to update, e.g. `{ rate_per_hour: 15000, jwt_secret: "new-secret", port: 3001 }`.
  - Validates types and allowed values (e.g. `session_completion_mode` in `['operator','kiosk']`); returns 400 on validation error.
  - Auth: admin only. On success: updates store; for immediate-effect keys invalidates cache; response can include `requires_restart: ['port', 'mongodb_uri', ...]` and `requires_auth_reconfirm: ['jwt_secret']` for the keys that were updated, so the admin knows to restart and/or warn users to re-login.
- Internal interface: **config service** exposes `get(key)` (and optionally `getConfig()`) returning effective value. For **immediate** keys it uses cached store + env fallback; for **restart_required** and **auth_reconfirm_required** keys it returns the **startup snapshot** (so the running process never sees a new value until restart). All consumers use this service instead of `process.env`.

## Component Breakdown
**What are the major building blocks?**

- **Backend**
  - **Config model / repository**: read/write the single config document in MongoDB (all keys).
  - **Config service**: at startup, load full config from store (or env fallback), keep **startup snapshot** for restart_required and auth_reconfirm_required keys; at runtime, for immediate-effect keys read from store with TTL cache and env fallback. Expose `get(key)` / `getConfig()`; all consumers use this.
  - **Config schema/metadata**: list of every key with type, allowed values, and **effect** (immediate | restart_required | auth_reconfirm_required); used for validation and for masking sensitive keys in GET.
  - **Config routes + controller**: GET (effective config, mask secrets, optional effect metadata); PATCH (any key, validate, persist, invalidate cache for immediate keys, return requires_restart / requires_auth_reconfirm for updated keys); admin-only middleware.
  - **Refactors**: every place that reads `process.env` for a backend setting is refactored to use the config service (SessionService, rate limiters, MQTT, pagination, server PORT, auth JWT_SECRET, CORS, etc.).
- **Database**: one collection (e.g. `configs`) with a single document holding all settings.
- No new frontend in scope; admin uses Postman or a future admin UI to call GET/PATCH.

## Design Decisions
**Why did we choose this approach?**

- **MongoDB for config store**: already in stack; single document holds all keys; env is fallback only when store is empty.
- **All settings changeable**: no env-only split for server-runtime settings; every such setting can be updated via PATCH. Effect types (immediate / restart_required / auth_reconfirm_required) make the cost of change explicit.
- **Admin-only API**: config is sensitive; GET masks secrets; only admins can read/write.
- **Startup snapshot for restart/auth-reconfirm keys**: the running process uses the value it had at startup for PORT, JWT_SECRET, MONGODB_URI, etc., so changing them in the store only takes effect after restart (and for JWT_SECRET, forces re-login).
- **Short TTL cache for immediate keys**: balances responsiveness to PATCH with avoiding a DB read on every request; 10–30s is a reasonable default.

**Alternatives considered:**
- **Keep some settings env-only**: rejected; goal is all server settings changeable with explicit effect (immediate / restart / auth-reconfirm).
- **File-based or Redis config**: rejected; use existing MongoDB and a single document to avoid new infrastructure.
- **Hot-reload JWT_SECRET** (tokens invalidated without restart): rejected for V1; "restart + re-login" is the single, predictable flow.

## Non-Functional Requirements
**How should the system perform?**

- **Performance**: config reads (via service) must add minimal latency; cache ensures most requests do not hit MongoDB.
- **Security**: config API is admin-only; GET response **masks** sensitive values (JWT_SECRET, URIs with credentials, payment secrets) so they are never exposed in plain text; PATCH can still update them (value sent in body is stored).
- **Reliability**: if MongoDB is briefly unavailable at runtime, config service falls back to env or startup snapshot so the app keeps running.
- **Scalability**: V1 uses a single global config document with low write volume; no cross-instance coordination. Multi-instance deployments share the same document; cache TTL keeps reads eventually consistent across instances.
