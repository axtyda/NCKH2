---
phase: implementation
title: Implementation Guide
description: Technical implementation notes, patterns, and code guidelines
---

# Implementation Guide — Mobile Offline Sync

## Development Setup
**How do we get started?**

- Confirm which mobile features and data domains need offline support (auth state, lots, layouts, recent sessions, membership, settings).
- Ensure core backend endpoints for those domains are documented and stable.
- Decide on a local storage solution (e.g. AsyncStorage, MMKV, or a small client DB like SQLite/Realm) suitable for the expected data volume.

## Code Structure
**How is the code organized?**

- Mobile:
  - `src/services/networkStatus.ts` — wraps native APIs/NetInfo to provide online/offline state.
  - `src/services/syncEngine.ts` — orchestrates sync cycles and queues.
  - `src/storage/` — domain-specific cache modules (`lotsStorage`, `sessionsStorage`, `userStorage`, etc.).
  - Integration hooks (e.g. `useSync`) to trigger syncs from app root.
- Backend (optional):
  - `mobileSyncRoutes` and handler if using a dedicated sync endpoint.

## Implementation Notes
**Key technical details to remember:**

- **Read-side caching**
  - On successful fetches (lots, sessions, user, membership), write normalized data into local storage along with `lastUpdatedAt`.
  - On app startup and when offline, read from cache first and render UI with a “last updated at” indicator.

- **Sync cycles**
  - Trigger on:
    - App start (if online).
    - Network status transition from offline → online.
    - Manual user actions (pull-to-refresh).
  - Each cycle:
    - Pull fresh data from backend (per-domain or via sync endpoint).
    - Update caches and in-memory state atomically per domain.

- **Write behavior (v1)**
  - For safety-critical operations (e.g. session exit), require online status and block offline attempts with clear messaging.
  - For low-risk operations (e.g. profile updates), start by requiring online status; queued writes can be considered later.

## Integration Points
**How do pieces connect?**

- Sync engine interacts with existing API clients; no new business logic should live in sync that isn’t already in backend or domain services.
- Other features (map, history, membership, settings) must read from shared caches or hooks that transparently support offline-first behavior.

## Error Handling
**How do we handle failures?**

- Sync errors should not crash the app; log them and show non-blocking error indicators or retry options.
- For per-domain failures, keep the last good cached state while indicating that refresh failed.

## Performance Considerations
**How do we keep it fast?**

- Limit the size and depth of cached data (e.g. last N sessions instead of full history).
- Avoid synchronous heavy operations on the main UI thread when reading/writing the cache.

## Security Notes
**What security measures are in place?**

- Consider which cached data is sensitive; rely on OS-level protections as appropriate and avoid caching secrets.
- Clear or invalidate sensitive cache portions on logout.

