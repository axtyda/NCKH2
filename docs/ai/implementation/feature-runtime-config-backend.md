---
phase: implementation
title: Implementation Guide
description: Technical implementation notes, patterns, and code guidelines
feature: runtime-config-backend
---

# Implementation Guide — Runtime Config (Backend)

## Config schema (source of truth)

The **config schema** is defined in `backend/lib/configSchema.js`. It lists every key with **type**, **effect**, **sensitive** (mask in GET), optional **enum**, and **default**. Use this module for validation (PATCH), merge order, and masking. Do not duplicate the key set elsewhere.

## All settings: effect types (reference)

**Every** setting is stored in the config store and changeable via PATCH. Behavior is determined by **effect**:

- **immediate** — read from store (cached); change takes effect within cache TTL; no restart, no re-auth.
- **restart_required** — read once at startup from store (or env); change takes effect after backend restart.
- **auth_reconfirm_required** — read at startup; after change + restart, all existing tokens invalid; users must re-login. (Implement as restart_required + documented re-auth consequence.)

**Immediate (hot-change):**

- `rate_per_hour` (number)
- `max_membership_covered_hours` (number, 0 = no cap)
- `bill_prefer_fixed_when_both` (boolean)
- `anpr_confidence_threshold` (number 0–1)
- `session_completion_mode` (string: `operator` | `kiosk`)
- `pagination_max_limit` (number)
- `session_stuck_threshold_hours` (number)
- `gate_open_duration_ms` (number)
- `default_guest_user_id` (string) — identity; can be immediate so new sessions use new guest ID without restart.
- `membership_payment_method` (string: `card` | `qr` | `nfc` | `visa` | `local_bank`) — SePay method used for membership checkout; default `qr`. Immediate.

**Restart required:**

- `port` (number)
- `node_env` (string: development | production | test)
- `mongodb_uri`, `mongodb_uri_test` (string) — mask in GET
- `cors_origins`, `frontend_url` (string) — mask or redact if contains secrets
- `mqtt_broker_url` (string)
- `mqtt_enabled` (boolean) — MQTT connect runs once at startup; restart to enable/disable.
- `session_rate_limit_window_ms`, `session_rate_limit_max` (number) — rate limiters read at middleware load time.
- `admin_login_rate_limit_window_ms`, `admin_login_rate_limit_max` (number)
- `sepay_base_url`, `sepay_return_url` (string)

**Auth re-confirm required (also restart required):**

- `jwt_secret` (string) — mask in GET; after change + restart, all JWTs invalid.
- `sepay_merchant_id`, `sepay_secret_key`, `sepay_webhook_secret` (string) — mask in GET; restart so payment middleware uses new creds; no token invalidation but document as sensitive.

**Script/seed-only (optional in store, or keep env-only for tooling):**

- `seed_*`, `auth_header`, `base_url` — can be in schema with effect `restart_required` or excluded from API and left as env-only for scripts; document either way.

## Development setup

- No new env vars required for runtime config itself; existing `.env` provides defaults.
- Optional: add a small script to seed the runtime config document from current env (for first deploy or reset).

## Code structure

- **Model**: e.g. `backend/models/Config.js` (or `AppConfig.js`) — Mongoose schema for a single document (e.g. `_id: 'runtime'`) with optional schema for known keys.
- **Service**: e.g. `backend/services/configService.js` — `getConfig()`, `get(key)`, merge logic, optional cache with TTL; `updateRuntimeConfig(updates)` for PATCH.
- **Routes**: e.g. `backend/routes/configRoutes.js` — GET and PATCH; mount under `/api/config` or `/api/admin/config`.
- **Controller**: e.g. `backend/controllers/ConfigController.js` — read effective config; validate and apply PATCH.
- **Consumers**: replace `process.env.RATE_PER_HOUR` (etc.) with `configService.get('rate_per_hour')` (or equivalent) in SessionService, rate limit middleware, MQTT service, pagination lib, session completion mode usage.

## Implementation notes

- **Merge order**: effective value = config store value if present, else env, else app default. Document defaults (e.g. in a `DEFAULTS` object).
- **Startup snapshot**: on server start, load the config doc (or env for missing keys) and store in memory the values for all **restart_required** and **auth_reconfirm_required** keys. For the lifetime of the process, `get(key)` for those keys returns this snapshot only (never re-read from DB until restart).
- **Validation**: on PATCH, allow any key in the schema; validate type and enum; 400 on invalid. Coerce number/boolean from string if needed.
- **Cache**: for **immediate** keys only: in-memory object refreshed every 15s (TTL) via setInterval, and immediately on PATCH via `refreshImmediateFromStore`. TTL choice: 15s balances freshness (PATCH visible within 15s even without explicit refresh) with avoiding DB load on every request. On PATCH, we call `refreshImmediateFromStore` so new immediate values are visible on the next GET without waiting for TTL. Configurable via `IMMEDIATE_CACHE_TTL_MS` in `configService.js`.
- **Security**: GET/PATCH admin-only. In GET response, **mask** sensitive keys (jwt_secret, mongodb_uri, sepay_*, etc.) with e.g. `"••••"` or `{ value_redacted: true }`; never return plain secrets.

## Full key reference (effect + masked)

All keys, effect types, and masked-in-GET: see `backend/lib/configSchema.js`. Summary: `rate_per_hour`, `session_completion_mode`, `pagination_max_limit`, `session_stuck_threshold_hours`, `gate_open_duration_ms`, `default_guest_user_id`, `membership_payment_method` (immediate); `port`, `node_env`, `mongodb_uri`, `cors_origins`, `mqtt_broker_url`, `mqtt_enabled`, rate limit keys, `sepay_base_url`, etc. (restart_required); `jwt_secret`, `sepay_merchant_id`, `sepay_secret_key`, `sepay_webhook_secret` (auth_reconfirm_required, masked). GET response includes an `effects` object mapping each key to its effect for client warnings. `.env.example` references this feature.

## Integration points

- **SessionService**: config service for `rate_per_hour`, `max_membership_covered_hours`, `bill_prefer_fixed_when_both`, `anpr_confidence_threshold`, `session_completion_mode`, `default_guest_user_id`.
- **Rate limiters**: config service for session and admin-login limits.
- **Pagination**: config service for `pagination_max_limit`.
- **MQTT**: config service for `mqtt_enabled`, `gate_open_duration_ms`, `mqtt_broker_url`; all read at startup (restart required to change).
- **Server (PORT, NODE_ENV)**: read from config service startup snapshot (restart_required).
- **Auth middleware (JWT)**: read `jwt_secret` from config service startup snapshot (auth_reconfirm_required).
- **CORS**: read `cors_origins` / `frontend_url` from config service startup snapshot (restart_required).
- **SePay**: read `sepay_*` from config service startup snapshot; mask in GET (restart_required / sensitive).
- **SepayMembershipService**: read `membership_payment_method` from config service (immediate) for membership checkout; fallback to `qr` if unset or not a gateway method.
- **Session stuck script**: config service (or env fallback) for `session_stuck_threshold_hours`.

## Error handling

- Config service: if DB read fails, log and fall back to env-only (or last cached) so app keeps running.
- PATCH: 400 for validation errors (unknown key, wrong type, invalid enum); 403 for non-admin; 500 only on unexpected DB errors.

## Security notes

- Config API is admin-only. Do not expose config on a public or unauthenticated endpoint.
- GET response **masks** sensitive values (jwt_secret, mongodb_uri, sepay_*, etc.) so they are never returned in plain text; PATCH body can still send new values to store.
- Changing `jwt_secret` via PATCH is persisted immediately but only used after restart; after restart all existing tokens are invalid and users must re-login.
