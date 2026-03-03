---
phase: design
title: System Design & Architecture
description: Define the technical architecture, components, and data models
---

# System Design & Architecture — Mobile Offline Sync

## Architecture Overview
**What is the high-level system structure?**

- React Native mobile client:
  - Maintains a local cache of key data sets (lots, layouts, recent sessions, membership, settings).
  - Detects network status changes and exposes an offline/online state to the UI.
  - Performs synchronization with the backend when online using existing or dedicated endpoints.

```mermaid
graph TD
  MobileApp["React Native App"] --> LocalStore["Local Cache (AsyncStorage/MMKV/DB)"]
  MobileApp -->|HTTPS + JWT| API["Express Backend"]
  API --> LotsAPI["Lots, Zones, Sessions, User APIs"]
  MobileApp --> NetStatus["NetworkStatus Monitor"]
  MobileApp --> SyncEngine["Sync Engine (pull & optional queued writes)"]
  SyncEngine --> API
  SyncEngine --> LocalStore
```

- **Key responsibilities**
  - Local store: persist last known data and queued operations.
  - Sync engine: orchestrate read-side refresh and optional write-side replay.
  - Backend: remain authoritative; optionally provide incremental sync for efficient updates.

## Data Models
**What data do we need to manage?**

- **Cached entities (read-side)**
  - Lots & layouts: list of lots, zones, slots, last updated timestamp.
  - Sessions: recent session summaries and details for the authenticated user.
  - Membership: user’s current membership snapshot.
  - Settings: local-only settings and server-backed preferences.

- **Sync metadata**
  - `lastSyncedAt` timestamp per domain (lots, sessions, membership, etc.).
  - Optional version/ETag or incrementing counter if backend supports it.

- **Queued write operations (optional for v1)**
  - Minimal representation of pending actions (e.g. profile updates).
  - `operation_id`, `type`, `payload`, `createdAt`, `status`.

## API Design
**How do components communicate?**

- **Existing endpoints reused for sync**
  - `GET /api/lots`, `GET /api/lots/:lot_id/zones` for layout.
  - `GET /api/sessions` and `GET /api/sessions/:session_id` for history.
  - `GET /users/:uid` and related endpoints for membership and profile.

- **Optional new sync endpoint**
  - `GET /api/mobile/sync?since=<ISO>`:
    - Returns all changes relevant to the current user since `since`:
      - Updated lots/layouts (or their simplified summary).
      - Updated sessions for the user.
      - Updated user/membership snapshot.
    - Response includes the backend’s notion of `serverTime`.

## Component Breakdown
**What are the major building blocks?**

- **Backend**
  - Optional sync handler/route that composes data from existing modules.
  - Minor indexing and timestamping support to enable incremental sync.

- **Mobile**
  - `networkStatus` module: wraps `@react-native-community/netinfo` (or similar).
  - `syncEngine` service:
    - Runs on app start and on network changes.
    - Pulls data from backend and updates local cache.
    - Optionally flushes a queue of pending writes.
  - Domain-specific caches:
    - `lotsCache`, `sessionsCache`, `userCache`, etc.

## Design Decisions
**Why did we choose this approach?**

- Favor a **simple, pull-based sync** model for v1:
  - Always treat backend as source of truth.
  - Accept that some operations are disabled offline rather than engineering full conflict resolution.
- Scope write-side offline behavior to safe operations (e.g. profile updates) and initially allow reads to dominate offline support.
- Design the sync endpoint (if implemented) as a small composition over existing domains to avoid duplication.

## Non-Functional Requirements
**How should the system perform?**

- **Performance**
  - Sync operations should be incremental where possible; avoid large full refreshes on every app open.
  - Local reads must be fast; choose an efficient storage solution.
- **Reliability**
  - Sync must be idempotent and resilient to partial failures (e.g. per-domain retries).
  - The app should never crash due to corrupted cached data; include defensive parsing and fallbacks.
- **Security**
  - Cached data should avoid storing highly sensitive fields unnecessarily and respect any OS-level secure storage policies when needed.

