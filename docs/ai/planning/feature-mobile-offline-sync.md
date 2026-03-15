---
phase: planning
title: Project Planning & Task Breakdown
description: Break down work into actionable tasks and estimate timeline
---

# Project Planning & Task Breakdown — Mobile Offline Sync

## Progress Summary (last updated)

- **Milestone 1:** Done — Requirements and design define cached entities (lots, layouts, sessions, membership, settings) and read-first, optional write-queue scope.
- **Milestone 2:** Done — Lots and lot-zones caching is implemented and used on the Explore screen with “last updated” and “may be stale” indicators. Network status and domain caches are implemented: sessions, user profile, and membership (plans + user-with-membership) with cache-first on History, Settings (profile + app), and Membership (overview + plans).
- **Milestone 3:** Done — Sync engine, Explore offline behavior, global offline banner, and offline write blocking (profile + notification prefs) implemented.

**Next priorities:** Run `/check-implementation` to verify against design and requirements. No remaining Phase 3 tasks.

---

## Milestones
**What are the major checkpoints?**

- [x] Milestone 1: Offline data strategy agreed (which data to cache, which operations to support offline).
- [x] Milestone 2: Local caching and network status detection implemented in the mobile app.
- [x] Milestone 3: Sync engine implemented with basic pull-based refresh and tested.

## Task Breakdown
**What specific work needs to be done?**

### Phase 1: Design & Backend Support
- [x] Decide on the minimal set of entities to support offline for v1 (lots, layouts, sessions, membership, settings).
- [x] Decide whether to implement a dedicated `/api/mobile/sync` endpoint or rely on per-feature endpoints (design: optional sync endpoint; v1 can use existing endpoints).
- [ ] If needed, implement sync endpoint and ensure relevant models have `updatedAt` or equivalent. *Deferred for v1.*

### Phase 2: Mobile Caching & Network Detection
- [x] Integrate network status monitoring in the app and expose an offline/online flag. *Done: `@react-native-community/netinfo`, `lib/networkStatus.ts`, `hooks/useNetworkStatus.ts`.*
- [x] Implement local storage modules for caching domain data (lots, sessions, user, membership).
  - [x] Lots and lot zones: implemented in `mobile-app/api/parking.ts` (AsyncStorage, `Cached<T>`, load/persist); Explore screen uses cache-first and persists on fetch.
  - [x] Sessions: `loadCachedSessions` / `persistSessionsCache` in `api/parking.ts`; History screen uses cache-first and “Last updated”.
  - [x] User profile: `loadCachedUserProfile` / `persistUserProfileCache` in `api/user.ts`; Settings profile and app screens use cache-first.
  - [x] Membership: `loadCachedMembershipPlans`, `persistMembershipPlansCache`, `loadCachedUserWithMembership`, `persistUserWithMembershipCache` in `api/memberships.ts`; overview and plans use cache-first; `refreshUser` persists user-with-membership.
- [x] Ensure app can start and render from cache when offline, with “stale data” indicators. *Done for Explore (lots/zones): cache-first load, “Last updated” + “Data may be stale” when &gt; 5 min. Explore skips fetch when offline; History, Settings, Membership use cache-first; global OfflineBanner when offline.*

### Phase 3: Sync Engine & UX
- [x] Implement a sync engine that:
  - Runs on app launch and when network becomes available. *Done: `lib/syncEngine.ts` (runSync), `components/SyncTrigger.tsx` in root layout; triggers on mount (online), on reconnect, and when user logs in.*
  - Pulls fresh data and updates caches. *Done: lots, sessions, user profile, membership plans, user-with-membership; per-domain errors do not block others.*
- [x] Define behavior for offline writes (which are blocked vs queued). *Enforced in UI: profile save and notification toggles (settings) blocked when offline with alert; Explore and other screens use cache-only when offline.*
- [x] Add UI elements indicating offline mode and last updated timestamps. *Explore: "Offline – showing cached data" hint and skip fetch when offline; global offline banner in root layout (`OfflineBanner`). Last updated on Explore and History.*

## Dependencies
**What needs to happen in what order?**

- Core mobile features (auth, parking map, history, membership, settings) must have stable APIs to know what to cache and sync.
- Backend optional sync endpoint (if used) must be implemented before wiring full sync engine.

## Timeline & Estimates
**When will things be done?**

- Phase 1: 0.5–1 day (design decisions, small backend changes).
- Phase 2: 1–1.5 days (caching and network detection).
- Phase 3: 1 day (sync engine, UX, and tests).

## Task Status Summary

| Status | Tasks |
|--------|--------|
| **Done** | Decide offline entities; decide sync endpoint strategy; lots + lot-zones cache (AsyncStorage) and cache-first + “last updated” / “stale” on Explore. |
| **Done** | Phase 3 complete: Explore offline + indicator, global banner, offline write blocking. |
| **Blocked** | None. |
| **Newly discovered** | None. |

## Risks & Mitigation
**What could go wrong?**

- **Risk:** Overcomplicating offline behavior leads to bugs and user confusion.  
  - **Mitigation:** Start with read-side caching and conservative write behavior; document limitations.
- **Risk:** Stale data leads to incorrect user assumptions (e.g. availability).  
  - **Mitigation:** Always show “last updated” timestamps and avoid implying real-time guarantees.
- **Risk:** Data corruption in local cache.  
  - **Mitigation:** Use versioned schemas and fall back to server data when parsing fails.

## Resources Needed
**What do we need to succeed?**

- Backend engineer for optional sync endpoint and timestamp strategy.
- Mobile engineer experienced with offline-capable apps and local storage.
- Test environment where connectivity can be toggled or simulated.

---

## Next steps

1. ~~**Integrate network status**~~ — Done: `@react-native-community/netinfo`, `lib/networkStatus.ts`, `hooks/useNetworkStatus.ts`. Next: use it on Explore to skip/defer fetch when offline and show offline indicator.
2. ~~**Extend caching**~~ — Done: sessions, user profile, membership plans and user-with-membership; cache-first on History, Settings (profile + app), Membership (overview + plans).
3. ~~**Sync engine**~~ — Done: `lib/syncEngine.ts` (runSync), `SyncTrigger` in root layout; runs on app start (when online), on reconnect, and when user logs in; pulls lots, sessions, user profile, membership plans, user-with-membership and updates caches.

When all implementation tasks are complete, run `/check-implementation` to verify against design and requirements.

