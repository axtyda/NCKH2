---
phase: requirements
title: Requirements & Problem Understanding
description: Clarify the problem space, gather requirements, and define success criteria
feature: runtime-config-backend
---

# Requirements & Problem Understanding — Runtime Config (Backend)

## Problem Statement
**What problem are we solving?**

- Today, all backend configuration is read from environment variables at **process startup**. Changing any value (rates, limits, toggles, thresholds) requires editing `.env` and **restarting or redeploying** the backend.
- Operations and admins cannot **tune behavior in real time** (e.g. adjust rate limits during an incident, change guest rate, toggle MQTT, or switch session completion mode) without a restart.
- Who is affected: **operations staff**, **site admins**, and **developers** who need to respond quickly to incidents or business changes without going through a full deploy cycle.
- Current workaround: change env, restart, or redeploy — which causes brief downtime and deployment overhead.

## Goals & Objectives
**What do we want to achieve?**

- Primary goals
  - Make **all** backend settings **changeable** via a single config store and admin API (GET to read, PATCH to update). No setting is env-only by design; env (or app defaults) only provide **initial values** when the config store is empty (e.g. first deploy).
  - Store **all** config in a **persistent store** (e.g. MongoDB) and serve it via an **admin API**. The catch: **some settings require a system restart** to take effect, and **some require authentication re-confirm** (e.g. after changing JWT secret, all existing tokens are invalid and users must log in again).
  - Classify every setting by **effect type**: **immediate** (hot-change), **restart_required**, or **auth_reconfirm_required** (and document that auth-reconfirm settings typically also require restart). The API and docs make this clear so admins know the consequences of changing a value.
- Secondary goals
  - **Backward compatibility**: env vars act as **defaults** when the config store has no value for a key; first deploy can seed the store from current env.
  - Document which settings have which **effect** (immediate / restart_required / auth_reconfirm_required) in `.env.example` and implementation docs.
- Non-goals (what's explicitly out of scope)
  - Building a full feature-flag or A/B platform; this is a single global config store for backend settings.
  - Changing the Session or User data models beyond adding a config store (e.g. a single config document or small collection).
  - Script/seed-only environment variables (e.g. `SEED_*`, `BASE_URL`, `AUTH_HEADER`) may remain env-only for CLI and seed scripts; all settings used by the running server are stored in the config store.

## User Stories & Use Cases
**How will users interact with the solution?**

- As an **operations manager**, I want to **change any setting** (rates, limits, CORS, JWT secret, etc.) from an admin API, and be told clearly which changes **take effect immediately** vs require **restart** or **re-login**, so I can plan changes and avoid surprises.
- As an **admin**, I want to **adjust rate limits** or **guest rate** at runtime (immediate effect) during an incident without restarting.
- As an **admin**, I want to **change CORS, PORT, or DB URI** via the same API, knowing the new value is stored and will apply **after the next restart**.
- As an **admin**, I want to **rotate JWT_SECRET** via the API and understand that after **restart**, all users must **re-authenticate** (existing tokens are invalid).
- As a **developer**, I want the backend to **read config through a central service** (with short TTL cache for immediate-effect keys) so behavior is consistent and changes propagate as intended.
- Key workflows: admin calls `GET /api/config` to see current values (sensitive values masked or redacted); admin calls `PATCH /api/config` to update any key; API response or docs indicate **effect** per key (immediate / restart_required / auth_reconfirm_required). First deploy: config store empty → env (or seed script) provides defaults.
- Edge cases: first deployment (no config document → use env); validation on PATCH; masking secrets in GET response; clear UX when PATCHing a key that requires restart or re-auth (e.g. return `{ applied: true, requires_restart: ['port', 'mongodb_uri'], requires_auth_reconfirm: ['jwt_secret'] }`).

## Success Criteria
**How will we know when we're done?**

- A **config store** exists (e.g. MongoDB) holding **all** backend settings (not a subset). Env (or app defaults) only supply initial/fallback values when the store has no value for a key.
- **Admin-only API**: `GET /api/config` returns current effective config; **sensitive keys** (e.g. JWT_SECRET, DB URI, payment secrets) are **masked** in the response (e.g. `"••••"` or key listed with `value_redacted: true`). `PATCH /api/config` can update **any** key (admin-only, validated). Response for PATCH can include metadata such as `requires_restart` and `requires_auth_reconfirm` for the keys that were updated, so the admin knows next steps.
- **Effect types** are defined and documented for every key:
  - **Immediate**: value is read by config service (with cache); change takes effect within cache TTL (e.g. 5–30s); no restart, no re-auth.
  - **Restart required**: value is stored but only read at process startup (e.g. PORT, MONGODB_URI, CORS_ORIGINS, MQTT_BROKER_URL); change takes effect after backend restart.
  - **Auth re-confirm required**: changing the value invalidates existing auth (e.g. JWT_SECRET); after restart, all users must log in again. Documented and optionally returned in PATCH response.
- Backend **services** read config through a **central config service**; immediate-effect keys use cache; restart-required keys are read once at startup from the store (or env if store empty).
- Documentation: `.env.example` and implementation docs list **all** keys and each key’s **effect** (immediate / restart_required / auth_reconfirm_required); requirements and design docs are in place and reviewed.

## Constraints & Assumptions
**What limitations do we need to work within?**

- Technical constraints: config store must use existing MongoDB; config reads must be fast (cached for immediate-effect keys); PATCH must validate types and allowed values; restart-required keys are only read at startup (or from a startup snapshot).
- Business constraints: only admins can read/write config; no per-tenant config in V1 (single global config).
- Time/budget constraints: none specified for this feature.
- Assumptions: all current .env-backed **server-runtime** settings are migrated into the config schema with an effect type; script/seed vars may stay env-only; env (or seed script) provides bootstrap defaults when the store is empty; existing code is refactored to use the config service for every server setting.

## Questions & Open Items
**What do we still need to clarify?**

- Exact API path: `/api/config` vs `/api/admin/config` (align with existing admin routes).
- Whether to keep an optional **audit log** for config changes (who, when, what) in V1 or defer.
- Cache TTL for immediate-effect keys (e.g. 10s vs 30s) and whether to support cache-bypass for GET.

**Resolved:** **auth_reconfirm_required** keys (e.g. JWT_SECRET) are read at startup only; "restart + re-login" is the single flow. Hot-reloading the secret (tokens invalidated immediately without restart) is out of scope for V1.
