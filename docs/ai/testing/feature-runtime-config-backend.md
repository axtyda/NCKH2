---
phase: testing
title: Testing Strategy
description: Define testing approach, test cases, and quality assurance
feature: runtime-config-backend
---

# Testing Strategy — Runtime Config (Backend)

## Test coverage goals

- Unit tests for config service: merge logic, env fallback, cache (if used), validation helper.
- Integration tests: GET/PATCH config API (auth, validation, persistence); one or more consumers (e.g. SessionService) using config service and reflecting runtime changes.
- No E2E required for V1; manual verification via Postman is acceptable.

## Unit tests

### Config service
- [ ] Merge: store value overrides env; missing key uses env; missing both uses app default.
- [ ] When config doc is missing or DB error, effective config falls back to env (and optional startup snapshot for restart/auth-reconfirm keys).
- [ ] **Startup snapshot**: for restart_required and auth_reconfirm_required keys, get(key) returns startup value only (does not change after store update until process restart).
- [ ] **Immediate keys**: read from store (with cache); after TTL or cache invalidation, next get() sees updated value.
- [ ] Cache: after TTL, next getConfig() for immediate keys hits DB; after PATCH of immediate key, cache invalidated.
- [ ] Validation: all schema keys accepted; wrong type or invalid enum returns validation error.
- [ ] Masking: helper or response builder masks sensitive keys (jwt_secret, mongodb_uri, sepay_*, etc.) for GET.

### Validation (keys and enums)
- [ ] session_completion_mode: only `operator` and `kiosk` accepted; others 400.
- [ ] Numbers: rate_per_hour, pagination_max_limit, port, etc. accept numbers; reject non-numeric or negative where inappropriate.
- [ ] Booleans: mqtt_enabled, bill_prefer_fixed_when_both accept true/false (or string "true"/"false" if coerced).
- [ ] Sensitive string keys (jwt_secret, mongodb_uri, sepay_*) accept non-empty string; can be validated for format if needed.

## Integration tests

- [x] GET /api/config as admin returns 200 and effective config; **sensitive keys are masked** (e.g. jwt_secret, mongodb_uri, sepay_* show "••••" or value_redacted).
- [x] GET response includes per-key **effects** metadata (immediate | restart_required | auth_reconfirm_required) for client warnings.
- [x] GET /api/config as non-admin returns 403.
- [ ] PATCH /api/config as admin with valid **immediate** keys updates store; subsequent GET returns updated values (after cache invalidation or TTL).
- [ ] PATCH with **restart_required** key (e.g. port): store updated; response includes `requires_restart` for that key; running process still uses old value until restart.
- [ ] PATCH with **auth_reconfirm_required** key (e.g. jwt_secret): store updated; response includes `requires_auth_reconfirm`; after restart, existing tokens invalid (manual or separate test).
- [ ] PATCH with invalid key or value returns 400.
- [ ] PATCH as non-admin returns 403.
- [ ] Consumer integration: set rate_per_hour via PATCH (immediate), then create/calculate bill and assert new rate is used. Optionally verify restart key (e.g. port) only used after restart (e.g. second process or mock).

## Test data

- Use test DB (MONGODB_URI_TEST) for integration tests; seed or create runtime config doc in beforeEach if needed.
- Unit tests can mock MongoDB and env; no real secrets in tests.

## Manual testing

- Postman: GET /api/config with admin JWT; confirm sensitive keys are masked. PATCH an immediate key (e.g. rate_per_hour); verify session billing uses new value without restart. PATCH a restart key (e.g. port); verify response indicates requires_restart; restart server and confirm new value in use. PATCH jwt_secret; restart; confirm existing JWT is rejected and user must re-login.

## Bug tracking

- Log any config-related bugs; add regression test for validation and merge behavior.
