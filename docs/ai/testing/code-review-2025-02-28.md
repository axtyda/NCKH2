---
title: Pre-Push Code Review
date: 2025-02-28
description: Pre-push code review findings for main branch before merge.
---

# Pre-Push Code Review — 2025-02-28

## 1. Context Gathered

| Item | Value |
|------|-------|
| **Branch** | `main` |
| **Scope** | Runtime config backend, session completion mode, users/membership/RFID, layout road placement, occupancy, security audit fixes, audit log |
| **Modified files** | 55 files (+1952 / -1455 lines) |
| **Design docs** | `feature-runtime-config-backend`, `feature-session-completion-mode`, `feature-users-membership-rfid`, `feature-layout-road-placement`, `security-audit-backend`, `feature-system-log-audit` |
| **Tests run** | Backend Jest; `occupancy.integration.test.js` failing |

## 2. Design Alignment Summary

- **Runtime config**: Config store, service (startup snapshot + TTL cache for immediate keys), admin GET/PATCH, masking, effect metadata.
- **Session completion mode**: `session_completion_mode` in config service (immediate key), operator/kiosk, safe default `operator`.
- **Users/membership/RFID**: MembershipCard, rfidUniqueness, grant-membership, assign-rfid, admin-only.
- **Layout road placement**: PATCH layout, layoutData (entry/exit 2×2), slot span (2 cells), lotHelpers validation.
- **Security audit**: CORS, helmet, admin login rate limit, occupancy role check, webhook signature verification.

## 3. Findings

### Blocking (fix before push)

| # | File | Issue | Impact | Recommendation |
|---|------|-------|--------|----------------|
| 1 | `backend/.env` | File shows as modified in git; may be tracked | Secrets could be committed | Verify `.env` is not tracked. If tracked: `git rm --cached backend/.env` and ensure `.gitignore` includes it. |
| 2 | `backend/__tests__/occupancy.integration.test.js` | Tests fail (404 on zone/slot creation) | Integration coverage broken | Debug/fix test setup (lot/zone creation flow, DB connection) before push. |
| 3 | `backend/routes/zoneRoutes.js` | `createZone` has no `requireAdmin` | Layout design states "admin-only" for createZone | Add `requireAdmin` to createZone: `router.post("/", requireAdmin, createZone)` |

### Important (fix soon)

| # | File | Issue | Impact | Recommendation |
|---|------|-------|--------|----------------|
| 4 | `backend/routes/zoneRoutes.js` | `updateZone`, `deleteZone` have no explicit admin check | Zone structure mutations are sensitive | Add `requireAdmin` to updateZone and deleteZone if design intends admin-only. |
| 5 | `backend/middleware/rateLimitAdminLogin.js` | Calls `configService.get()` at module load time | configService may not be initialized yet; values captured once | Acceptable (falls back to env/default) but add a comment about load-time invocation. |
| 6 | `backend/services/payments/SepayAdapter.js` | Debug `console.log` in `buildCheckoutFormFields` (lines 154–157) | Logs checkout data to stdout in non-sandbox runs | Remove or guard with `NODE_ENV !== 'production'` / log level. |

### Nice-to-have

| # | File | Issue | Impact | Recommendation |
|---|------|-------|--------|----------------|
| 7 | `backend/controllers/ConfigController.js` | GET response mixes `effects` at top-level alongside config keys | Slightly unusual response shape | Consider `{ config: masked, effects }` or document the structure. |
| 8 | Security audit doc | "Add input validation for occupancy body" still pending | Design/audit expectation | Implement schema validation for occupancy (status enum, max lengths, detection_confidence range). |

## 4. Cross-Cutting Checks

| Check | Result |
|-------|--------|
| Naming consistency | ✅ |
| Docs/comments | Implementation docs updated |
| Config API auth | `/api/config` uses `authenticate` + `requireAdmin` in server.js |
| CORS | Uses explicit origins via configService |
| Helmet | Enabled with CSP form-action for SePay |
| Webhook verification | SePay X-Secret-Key verification in place |
| Audit log | Config PATCH writes to auditLog |
| Users/membership | Rejects membership_plan/rfid_cards in create/update; grant/assign are admin-only |

## 5. Summary Table

| Severity | Count | Items |
|----------|-------|-------|
| **Blocking** | 3 → 0 | All addressed: .env verified, tests passing, requireAdmin added |
| **Important** | 4 → 0 | All addressed: zone auth, rate-limit comment, SePay log guarded |
| **Nice-to-have** | 2 | Config GET shape, occupancy input validation |

## 6. Final Checklist

| Item | Initial | After follow-up |
|------|---------|-----------------|
| Design alignment | ⚠️ createZone admin check missing | ✅ All zone mutations admin-protected |
| Logic gaps | OK | OK |
| Security | ⚠️ .env tracking risk; otherwise addressed | ✅ .env verified not tracked |
| Tests | ⚠️ occupancy tests failing | ✅ All passing |
| Docs | ✅ Updated | ✅ Updated |

## 7. Recommended Actions (for later)

1. **Verify `.env`**: Ensure `backend/.env` is not tracked and that secrets have never been committed.
2. **Add requireAdmin to createZone**: `router.post("/", requireAdmin, createZone)` in `zoneRoutes.js`.
3. **Fix occupancy tests**: Resolve 404 on zone/slot creation (DB, route setup, or request body).
4. **Remove/guard SePay debug log**: In `SepayAdapter.buildCheckoutFormFields`, remove or gate the `console.log`.
5. **Optionally**: Add `requireAdmin` to `updateZone` and `deleteZone` per design.
6. **Optionally**: Implement occupancy input validation per security audit.

---

## 8. Progress Update (2025-02-28)

| Action | Status | Notes |
|--------|--------|-------|
| Verify `.env` | ✅ Done | `git ls-files backend/.env` empty; `.gitignore` includes `.env*` and `backend/.env*`. |
| Add requireAdmin to createZone | ✅ Done | `router.post("/", requireAdmin, createZone)`. |
| Fix occupancy tests | ✅ Done | All 8 tests pass. |
| Guard SePay debug log | ✅ Done | Wrapped in `NODE_ENV !== 'production'`. |
| Add requireAdmin to updateZone/deleteZone | ✅ Done | Both routes now use `requireAdmin`. |
| Add rate-limit load-time comment | ✅ Done | Comment added in `rateLimitAdminLogin.js`. |
| Occupancy input validation | ⏳ Pending | Nice-to-have per security audit. |

### Test isolation note

Integration tests that use a shared MongoDB can fail when Jest runs them in parallel (`beforeEach` wipes the DB while other tests are mid-run). Run zone/occupancy integration tests serially: `npm run test:integration` (or `jest --runInBand --testPathPattern=integration`).

### Remaining (optional)

- **Occupancy input validation**: Schema validation for status enum, max lengths, detection_confidence range.
- **Config GET shape**: Consider `{ config, effects }` or document current structure.

---

## 9. Code Review — Scalability Phase 1 + Test Fixes (2025-02-28)

**Scope:** Changes for Scalability Medium-Term Phase 1 (room-based `slot_occupancy`, TTL, DeviceTelemetry sampling), test fixes (ZoneController, PaymentService), and related docs. Other modified files in the working tree (GuidanceController, KioskController, SepayAdapter, Postman, etc.) are out of scope for this design.

**Design reference:** `docs/ai/design/feature-scalability-medium-term-phase1.md`

### 9.1 Design alignment

| Design intent | Implementation | Status |
|---------------|----------------|--------|
| Emit `slot_occupancy` only to `io.to('lot:' + lot_id)` | `occupancyService.js`: `io.to('lot:' + lot_id).emit(...)` | ✅ |
| Clients must `subscribe_lot(lot_id)` to receive | Documented in `knowledge-iot-devices-mqtt.md` | ✅ |
| TTL index on `SlotOccupancyHistory.detected_at` | Model: `expireAfterSeconds` from env (default 90 days) | ✅ |
| Config vars: TTL days, telemetry interval | `configSchema.js` + `.env.example` | ✅ |
| DeviceTelemetry sampled by interval; Device updated every message | `mqttService.js`: Map + interval; Device `findOneAndUpdate` outside sampling block | ✅ |
| First message per device always stored | `last ?? 0` so first insert allowed | ✅ |
| Migration script for existing collections | `scripts/addOccupancyTTLIndex.js` | ✅ |

### 9.2 Findings

#### Blocking (fix before push)

| # | File | Issue | Impact | Recommendation |
|---|------|-------|--------|----------------|
| — | — | None | — | — |

#### Important (fix soon)

| # | File | Issue | Impact | Recommendation |
|---|------|-------|--------|----------------|
| 1 | `backend/models/SlotOccupancyHistory.js` | ~~`TTL_DAYS` from env not validated~~ | — | **Done:** Clamp to min 1 day; NaN/invalid → default 90. |
| 2 | `backend/services/mqttService.js` | ~~`TELEMETRY_INTERVAL_MS` not validated~~ | — | **Done:** Clamp to min 1000 ms; NaN/invalid → default 60000. |
| 3 | `backend/scripts/addOccupancyTTLIndex.js` | ~~Re-running with different TTL causes IndexOptionsConflict~~ | — | **Done:** Doc updated (collMod / drop index); catch code 85 and print hint. |

#### Nice-to-have

| # | File | Issue | Impact | Recommendation |
|---|------|-------|--------|----------------|
| 4 | `backend/services/occupancyService.js` | Emit uses param `lot_id`; return uses `lot.lot_id` | Minor consistency; both valid after `resolveLotZoneSlot` | Consider `lot.lot_id` in emit for consistency with return. |
| 5 | `backend/services/mqttService.js` | `handleMessage` and `clearTelemetrySamplingState` exported for tests | Slightly larger public API | Acceptable; document as test support or keep as-is. |
| 6 | `backend/__tests__/slotOccupancy.room.integration.test.js` | Uses fixed 50 ms / 200 ms delays for socket and assert | May be flaky on slow CI | Consider event-driven assert (e.g. resolve Promise on first `slot_occupancy`) with timeout fallback. |

### 9.3 Cross-cutting

| Check | Result |
|-------|--------|
| Naming | `lot_id`, `subscribe_lot`, room `lot:{id}` consistent with design |
| Security | No new auth surface; `lot_id` from resolved lot/params; room names not used for authorization |
| Error handling | TTL index at model load; migration script exits on error; telemetry save already has `.catch(() => {})` |
| Docs | `knowledge-iot-devices-mqtt.md` and `.env.example` updated; planning doc status updated |
| Tests | Unit: occupancyService (room emit), mqttService.telemetrySampling; integration: slotOccupancy.room; ZoneController + PaymentService fixes |

### 9.4 Summary

| Severity | Count |
|----------|-------|
| **Blocking** | 0 |
| **Important** | 3 (config validation + migration doc) |
| **Nice-to-have** | 3 |

**Verdict:** Safe to push from a Scalability Phase 1 and test-fix perspective. Recommend addressing config validation (TTL_DAYS, TELEMETRY_INTERVAL_MS) and migration script behavior in a follow-up if not done before push.
