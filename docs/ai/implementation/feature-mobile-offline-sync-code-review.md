# Code Review — Mobile Offline Sync (Pre-Push)

**Feature:** mobile-offline-sync  
**Design reference:** `docs/ai/design/feature-mobile-offline-sync.md`  
**Scope:** Mobile-app offline sync changes (lib/, api cache & clear, hooks, components, Explore/History/Settings/Membership screens, useAuth logout).

---

## 1. Design alignment

- **Architecture:** Local cache (AsyncStorage), network status (NetInfo), sync engine (pull-only), cache-first read and persist on fetch — **aligned.**
- **Data flow:** Read from cache first, show last updated; sync on app start and reconnect; clear sensitive caches on logout — **aligned.**
- **Non-functional:** Sync is resilient to partial failures (Promise.allSettled); defensive cache parsing (null on invalid); no crash on bad cache — **aligned.**

---

## 2. File-by-file findings

### lib/syncEngine.ts
- **Logic:** runSync checks isOnline, builds task list (lots always; sessions/profile/plans/userWithMembership when userId), uses Promise.allSettled, fills result.errors. **OK.**
- **Security:** No secrets logged; errors stored in-memory in SyncResult. **OK.**
- **Error handling:** Does not throw; partial failures leave successful domains persisted. **OK.**

### lib/networkStatus.ts
- **Logic:** stateToStatus maps NetInfo state to isOnline (connected and (null or true) for isInternetReachable). **OK.**
- **API:** getNetworkStatus, subscribeToNetworkStatus. **OK.**

### hooks/useNetworkStatus.ts
- **Logic:** Initial getNetworkStatus + subscribe; cleanup on unmount. **OK.**

### components/SyncTrigger.tsx
- **Logic:** Runs runSync when online and (cameOnline || first run || userIdJustSet); catches runSync rejection. **OK.**
- **Gap:** SyncResult is ignored; partial sync failures are not surfaced in UI. Design allows “retry or surface error” — **nice-to-have:** show non-blocking “Some data couldn’t refresh” or retry.

### components/OfflineBanner.tsx
- **Logic:** Renders banner when !isOnline. **OK.**
- **A11y:** Banner is presentational; consider `accessibilityRole="alert"` and `accessibilityLabel` for screen readers — **nice-to-have.**

### api/parking.ts
- **Sessions cache:** loadCachedSessions validates `parsed.data.data` as array (fixed in writing-test). **OK.**
- **clearSessionsCache:** Best-effort removeItem. **OK.**
- **Security:** lotId in getLotZones and cache key uses encodeURIComponent / string key; lotId from app state, not raw user input. **OK.**

### api/user.ts, api/memberships.ts
- **Cache keys:** uid/userId come from useAuth (server-authenticated). **OK.**
- **Clear on logout:** clearUserProfileCache(uid), clearUserWithMembershipCache(uid) called with captured uid. **OK.**

### hooks/useAuth.tsx
- **Logout:** Captures uid, clears state and persistAuth(null), then clears sessions/profile/userWithMembership caches. **OK.**
- **Order:** Caches are cleared after auth state is cleared; clear* are try/catch so logout completes even if one clear fails. **OK.**
- **Race:** Small window where UI might read cache after state clear but before clear* finish — **important** but acceptable for v1; document or add a short delay if needed later.

### app/(tabs)/explore.tsx
- **Offline:** loadLots and loadLotDetail skip network when !isOnline; show “Offline – showing cached data” / “no cached layout”; cache read first for lot detail. **OK.**
- **Error handling:** try/catch with user-facing messages. **OK.**

### app/(tabs)/history.tsx, app/settings/*, app/membership/*
- **Cache-first:** Load cache then fetch; persist on success. **OK.**
- **Offline block:** Profile save and notification toggles show alert and/or disabled when !isOnline. **OK.**

---

## 3. Cross-cutting checks

- **Naming:** Consistent (loadCached*, persist*Cache, clear*Cache, useNetworkStatus, runSync). **OK.**
- **Docs:** Planning, implementation, testing, and check-implementation docs updated. **OK.**
- **Tests:** Unit tests for cache load/persist/clear, sync engine, network status; 65 tests passing. **OK.**
- **Config:** No new env or config required for offline sync. **OK.**

---

## 4. Findings summary

| Severity       | File / area              | Issue | Recommendation |
|----------------|--------------------------|--------|----------------|
| **Blocking**   | —                        | None.  | —              |
| **Important**  | useAuth logout           | Cache clear runs after state clear; brief window where cache could still be read. | Accept for v1; optionally document or add a comment. |
| **Nice-to-have** | SyncTrigger            | Partial sync errors not shown to user. | Consider non-blocking “Some data couldn’t refresh” or retry. |
| **Nice-to-have** | OfflineBanner          | No accessibility role/label. | Add `accessibilityRole="alert"` and `accessibilityLabel`. |
| **Nice-to-have** | api/user, memberships  | uid/userId in cache keys are from auth; no sanitization. | Low risk; optional: restrict to alphanumeric/expected format if desired. |

---

## 5. Conclusion and next steps

- **Verdict:** No blocking issues. Implementation matches design; logout clears sensitive caches; tests cover cache and sync behavior.
- **Next:** Safe to push/PR. Optionally address important/nice-to-have items in a follow-up.
- **After push:** Run full test suite and manual smoke (offline/online, logout, cache visibility) if not already done.
