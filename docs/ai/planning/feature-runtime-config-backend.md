---
phase: planning
title: Project Planning & Task Breakdown
description: Break down work into actionable tasks and estimate timeline
feature: runtime-config-backend
---

# Project Planning & Task Breakdown — Runtime Config (Backend)

## Current state (last updated)

- **Implementation progress:** Phase 1 and Phase 2 complete. Next: Phase 3 (cache, all consumers, docs).
- **Existing code:** `GET /api/config` exists in `routes/configRoutes.js` and returns only `session_completion_mode` from env (via `lib/sessionCompletionMode.js`); protected by `authenticate` (any JWT), not admin-only. No MongoDB config store, no PATCH, no config service. This endpoint will be **replaced or extended** by the full runtime-config API (admin-only GET with masking + PATCH with effect metadata).
- **Blockers:** None.
- **Next focus:** Phase 3 — cache (3.1), all consumers (3.2), docs (3.3), final tests (3.4).

## Milestones
**What are the major checkpoints?**

- [ ] **M1**: Config store and config service — model (all keys), merge logic, env fallback, **startup snapshot** for restart_required and auth_reconfirm_required keys, no API yet.
- [x] **M2**: Admin API (GET with masking, PATCH any key) and validation; return effect metadata on PATCH; at least one consumer refactored to use config service.
- [x] **M3**: All consumers refactored (immediate + restart + auth-reconfirm); cache TTL for immediate keys; docs and tests.

## Task Breakdown
**What specific work needs to be done?**

### Phase 1: Foundation (Config store + service)
- [x] **1.1** Define config schema: **all** keys with type, allowed values, and **effect** (immediate | restart_required | auth_reconfirm_required); which keys are **sensitive** (masked in GET). Document in design/implementation.
- [x] **1.2** Add MongoDB model/collection for config (e.g. `Config` model, single doc `_id: 'app'`). Optional: seed script that copies current env into the doc for first-time deploy.
- [x] **1.3** Implement config service: at startup load full config from store (or env), keep **startup snapshot** for restart_required and auth_reconfirm_required keys; for immediate keys read from store with env fallback. Expose `get(key)` / `getConfig()`. No cache in 1.3; add in Phase 3.
- [x] **1.4** Add unit tests for config service (merge order, missing keys → env; missing doc → env; startup snapshot used for restart/auth-reconfirm keys; immediate keys read from store).

### Phase 2: Admin API + first consumer
- [x] **2.1** Replace/extend existing `routes/configRoutes.js`: add `GET` (effective config, **sensitive keys masked**, admin-only) and `PATCH` (any key, admin-only). Response can include `requires_restart` and `requires_auth_reconfirm` for updated keys. Decide path: `/api/config` vs `/api/admin/config`; if keeping `/api/config`, switch to admin-only (current route is any authenticated user).
- [x] **2.2** Implement PATCH validation: allow any key in schema; validate types and enums; 400 on invalid payload.
- [x] **2.3** Refactor at least one consumer to use config service (e.g. SessionService for `RATE_PER_HOUR` or `SESSION_COMPLETION_MODE`). Verify GET/PATCH and that consumer behavior.
- [x] **2.4** Integration tests: GET returns effective config and masks sensitive keys; PATCH updates store; immediate-key change visible on next GET (after cache invalidation); PATCH of restart key returns `requires_restart`; invalid PATCH returns 400; non-admin gets 403.

### Phase 3: All consumers + cache + docs
- [x] **3.1** Add short TTL in-memory cache for **immediate** keys only. Invalidate on PATCH of an immediate key; document choice.
- [x] **3.2** Refactor **all** consumers to use config service: SessionService (immediate keys); rate limiters; pagination; MQTT (immediate + broker URL from startup snapshot); server PORT, NODE_ENV; auth JWT_SECRET (startup snapshot); CORS; SePay (startup snapshot); session stuck script. Remove direct `process.env` reads for every setting.
- [x] **3.3** Update `.env.example` and implementation docs: list **all** keys with **effect** (immediate / restart_required / auth_reconfirm_required) and which are masked in GET. Link to this feature doc.
- [x] **3.4** Final tests and manual check: PATCH immediate key → verify behavior after cache TTL; PATCH restart key → verify stored and response includes requires_restart; PATCH jwt_secret → verify requires_auth_reconfirm and that after restart tokens are invalid.

## Dependencies
**What needs to happen in what order?**

- 1.1 → 1.2, 1.3 (schema and merge logic before DB and service).
- 1.2, 1.3 → 2.1, 2.2 (API needs service and store).
- 2.1–2.2 → 2.3 (first consumer refactor after API works).
- 2.x → 3.1 (cache can be added once API and one consumer work).
- 3.1 → 3.2 (refactor remaining consumers with cache in place).
- No external service dependencies beyond existing MongoDB and auth.

## Timeline & Estimates
**When will things be done?**

- Phase 1: ~0.5–1 day (model, service, tests).
- Phase 2: ~0.5–1 day (API, validation, one consumer, integration tests).
- Phase 3: ~1–1.5 days (cache, all consumers, docs, final tests).
- Total: ~2–3.5 days for one developer, depending on number of consumers and test depth.

## Task status summary (reconciled)

| Task | Status | Note |
|------|--------|------|
| 1.1 | Done | Schema in backend/lib/configSchema.js |
| 1.2 | Done | Config model (backend/models/Config.js), seed script (scripts/seedConfigFromEnv.js) |
| 1.3 | Done | Config service (backend/services/configService.js) |
| 1.4 | Done | Unit tests (__tests__/configService.test.js) |
| 2.1 | Done | ConfigController, GET masked + PATCH, admin-only; refreshImmediateFromStore |
| 2.2 | Done | configValidation.js; 400 on unknown key / invalid type or enum |
| 2.3 | Done | SessionService uses configService for rate_per_hour, default_guest_user_id, max_membership_covered_hours, bill_prefer_fixed_when_both |
| 2.4 | Done | Integration tests: PATCH→GET immediate key; requires_restart; requires_auth_reconfirm |
| 3.1–3.4 | Not started | Cache, all consumers, docs, final tests |

**Newly discovered:** Existing `GET /api/config` (session_completion_mode only, any authenticated user) must be replaced or extended to admin-only full config API with GET (masking) + PATCH (effect metadata). Integration test `configRoutes.integration.test.js` currently targets the old shape and will need to be updated for admin-only and new response shape.

## Risks & Mitigation
**What could go wrong?**

- **Risk**: Consumers scattered across codebase; missing a `process.env` read. **Mitigation**: grep for all env var names used for config; add checklist in implementation doc; every setting must go through config service.
- **Risk**: Cache makes tests flaky or hides PATCH. **Mitigation**: short TTL and/or cache invalidation on PATCH; tests can mock config service or wait TTL.
- **Risk**: Breaking existing callers of `GET /api/config` (e.g. kiosk/operator UIs that only need session_completion_mode). **Mitigation**: either keep a separate read-only endpoint for that use case, or require those clients to use admin/sufficient role and accept the new response shape; document in handoff.
- **Mitigation**: Keep config key set documented so future code uses config service for any new tunable.

## Resources Needed
**What do we need to succeed?**

- Backend repo access; MongoDB; existing admin auth. No new infrastructure.
- Implementation and testing docs in `docs/ai/implementation/feature-runtime-config-backend.md` and `docs/ai/testing/feature-runtime-config-backend.md`.
