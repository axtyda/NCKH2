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
| **Blocking** | 3 | .env tracking, failing occupancy tests, createZone missing requireAdmin |
| **Important** | 4 | Zone update/delete auth, rate limit load-time comment, SePay checkout logging |
| **Nice-to-have** | 2 | Config GET shape, occupancy input validation |

## 6. Final Checklist

| Item | Status |
|------|--------|
| Design alignment | ⚠️ createZone admin check missing |
| Logic gaps | OK |
| Security | ⚠️ .env tracking risk; otherwise addressed |
| Tests | ⚠️ occupancy tests failing |
| Docs | ✅ Updated |

## 7. Recommended Actions (for later)

1. **Verify `.env`**: Ensure `backend/.env` is not tracked and that secrets have never been committed.
2. **Add requireAdmin to createZone**: `router.post("/", requireAdmin, createZone)` in `zoneRoutes.js`.
3. **Fix occupancy tests**: Resolve 404 on zone/slot creation (DB, route setup, or request body).
4. **Remove/guard SePay debug log**: In `SepayAdapter.buildCheckoutFormFields`, remove or gate the `console.log`.
5. **Optionally**: Add `requireAdmin` to `updateZone` and `deleteZone` per design.
6. **Optionally**: Implement occupancy input validation per security audit.
