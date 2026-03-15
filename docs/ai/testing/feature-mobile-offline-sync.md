---
phase: testing
title: Testing Strategy
description: Define testing approach, test cases, and quality assurance
---

# Testing Strategy — Mobile Offline Sync

## Test Coverage Goals
**What level of testing do we aim for?**

- Unit test coverage for cache read/write/clear logic, sync engine, and network status (target: high coverage on offline/sync code paths).
- Integration tests for app behavior across online/offline transitions (deferred to manual or E2E where needed).
- Alignment with requirements/design acceptance criteria.

## Unit Tests
**What individual components need testing?**

### Mobile storage & sync
- [x] Domain storage modules correctly persist and retrieve data. — **api/parking.test.ts** (lots, zones, sessions), **api/user.test.ts** (profile cache), **api/memberships.test.ts** (plans, user-with-membership).
- [x] `updatedAt` is correctly stored and returned. — Covered in persist/load cache tests.
- [x] Sync engine triggers appropriate fetches on explicit calls. — **lib/syncEngine.test.ts** (runSync with userId null vs U1, offline skips sync).
- [x] Sync engine handles partial failures and leaves cache in a consistent state. — **lib/syncEngine.test.ts** (reports per-domain errors, other domains still persisted).
- [x] Cache clear on logout (sessions, user profile, user-with-membership). — **api/parking.test.ts** (clearSessionsCache), **api/user.test.ts** (clearUserProfileCache), **api/memberships.test.ts** (clearUserWithMembershipCache).

### Network status
- [x] Network status module maps native events to online/offline flags correctly. — **lib/networkStatus.test.ts** (getNetworkStatus, subscribeToNetworkStatus, isOnline behavior).

## Integration Tests
**How do we test component interactions?**

- [ ] **Deferred:** App loads data while online, then is restarted offline and reads from cache — manual or E2E.
- [ ] **Deferred:** App starts offline, shows cached data, then goes online and refreshes — manual or E2E.
- [ ] **Deferred:** Certain operations are blocked when offline with appropriate user messaging — manual or E2E.

## End-to-End Tests
**What user flows need validation?**

- [ ] **Deferred:** User opens app with connection, navigates map/history/membership, then reopens without connection and sees cached content.
- [ ] **Deferred:** While offline, user attempts a disallowed operation and receives clear feedback.
- [ ] **Deferred:** Connection is restored, app syncs, and user sees updated data without manual restart.

## Test Files & Coverage

| Test file | Modules covered | Notes |
|-----------|-----------------|--------|
| **api/parking.test.ts** | Lots/zones/sessions cache (load, persist, clear), getLots, getLotZones, getUserSessions, getSessionById, helpers | Sessions cache: persist/load, missing/invalid, clearSessionsCache. |
| **api/user.test.ts** | getUserProfile, updateUserProfile, loadCachedUserProfile, persistUserProfileCache, clearUserProfileCache | Profile cache: persist/load, missing/invalid, clear. |
| **api/memberships.test.ts** | getMembershipPlans, getCurrentUserWithMembership, initiateSepayMembershipPurchase, cache helpers, clearUserWithMembershipCache | Plans and user-with-membership cache + clear. |
| **lib/networkStatus.test.ts** | getNetworkStatus, subscribeToNetworkStatus | Offline/online, isInternetReachable null. |
| **lib/syncEngine.test.ts** | runSync | Offline no-op, sync lots only (userId null), sync all domains (userId), per-domain errors. |

**Coverage (api/** only, per jest.config):** parking.ts ~97% lines, user.ts ~96%, memberships.ts ~89%. auth.ts and wallet.ts 0% (out of scope for offline-sync).

**Command:** `npm test` or `npm run test:coverage` in `mobile-app/`.

## Test Data
**What data do we use for testing?**

- Mocks: AsyncStorage (in-memory Map), NetInfo (mock state + __setState), authorizedFetch.
- Representative lots, sessions, user profile, and membership payloads in test cases.

## Test Reporting & Coverage
**How do we verify and communicate test results?**

- `npm run test:coverage` — coverage for api/**/*.ts (see Coverage column in output).
- Critical paths: cache load/persist/clear, sync engine (offline + per-domain failure), network status.

## Manual Testing
**What requires human validation?**

- UX with offline banners, last-updated indicators, and error messages.
- Behavior across platforms (iOS/Android) and different network types (Wi-Fi, cellular).
- Logout then login as another user: no previous user’s sessions/profile visible.

## Performance Testing
**How do we validate performance?**

- Manual: startup time when reading from cache; sync cycles do not freeze UI.

## Bug Tracking
**How do we manage issues?**

- Label bugs related to offline/sync clearly and add regression tests after fixes.

## Summary
- **Unit tests added:** Sessions cache (load, persist, clear) in parking.test.ts; user profile cache (load, persist, clear) in user.test.ts; membership plans and user-with-membership cache (load, persist, clear) in memberships.test.ts. Total **65** tests passing.
- **Fix applied:** loadCachedSessions validation corrected to check `Array.isArray(parsed.data.data)` so cached payload shape is accepted.
- **Deferred:** Integration and E2E scenarios for online/offline transitions and logout visibility; recommend manual or Playwright/Detox when adding E2E.
