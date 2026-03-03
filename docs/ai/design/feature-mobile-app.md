---
phase: design
title: System Design & Architecture
description: Define the technical architecture, components, and data models
---

# System Design & Architecture — Mobile App (Roadmap)

## Architecture Overview
**What is the high-level system structure?**

- A React Native mobile client that:
  - Uses JWT-based auth to connect to the existing Express backend.
  - Composes multiple feature areas:
    - `mobile-user-auth`
    - `mobile-parking-map`
    - `mobile-history-receipts`
    - `mobile-membership`
    - `mobile-settings`
    - `mobile-offline-sync`
- Backend remains the single API for both web/operator interfaces and the mobile app.

```mermaid
graph TD
  MobileApp["React Native Mobile App"] -->|HTTPS + JWT| API["Express Backend (/api, /users)"]
  API --> AuthModule["User/Admin Auth"]
  API --> SessionModule["Sessions & Billing"]
  API --> LotModule["Lots, Zones, Occupancy"]
  API --> MembershipModule["Membership & RFID"]
  API --> UserModule["Users & Preferences"]

  subgraph Mobile Features
    Auth["Auth Stack (login/register)"]
    Map["Parking Map & Lot Detail"]
    History["History & Receipts"]
    Member["Membership"]
    Settings["Settings & Profile"]
    Offline["Offline Sync & Cache"]
  end

  MobileApp --> Auth
  MobileApp --> Map
  MobileApp --> History
  MobileApp --> Member
  MobileApp --> Settings
  MobileApp --> Offline
```

- Navigation is organized around:
  - An **auth stack** for unauthenticated users.
  - A **main tab or drawer** for authenticated users (Map, History, Membership, Settings).

## Data Models
**What data do we need to manage at app level?**

- Shared app-level types for:
  - `User` and `AuthToken` (from `mobile-user-auth`).
  - `Lot`, `Zone`, `Slot`, `OccupancyStatus` (from `mobile-parking-map`).
  - `Session` and `Receipt` (from `mobile-history-receipts`).
  - `MembershipPlan` and `UserMembership` (from `mobile-membership`).
  - `UserProfile` and `Preferences` (from `mobile-settings`).
  - `Cached*` and `SyncMetadata` (from `mobile-offline-sync`).

- These should be defined in a **shared `types` module** and reused across screens and API clients.

## API Design
**How do components communicate?**

- The mobile app uses:
  - Auth endpoints defined in `mobile-user-auth`.
  - Lot/map endpoints from `mobile-parking-map`.
  - Session/history endpoints from `mobile-history-receipts`.
  - Membership endpoints from `mobile-membership`.
  - User/profile/preferences endpoints from `mobile-settings`.
  - Optional sync endpoint(s) from `mobile-offline-sync`.

- At the app level:
  - A central API client handles base URL, auth headers, error handling, and retry/backoff.
  - Feature-specific API modules sit on top of the shared client.

## Component Breakdown
**What are the major building blocks?**

- **Mobile**
  - Root:
    - `App.tsx` and navigation setup (auth stack + main tabs).
    - Global providers for auth, theme, and sync.
  - Feature modules:
    - `auth/`, `map/`, `history/`, `membership/`, `settings/`, `offline/` (as described in each feature doc).
  - Shared:
    - `components/` (buttons, inputs, layout primitives).
    - `design/` (theme and tokens that align with existing frontend design system).
    - `types/` (shared models).
    - `services/` (api client, sync engine, network status).

- **Backend**
  - No new monolithic “mobile API”; features are composed from:
    - Existing session/lot/membership/user modules.
    - Feature-specific additions already designed in sub-feature docs.

## Design Decisions
**Why did we choose this approach?**

- Keep backend feature modules decoupled and well-documented, while presenting a **unified app experience** via navigation and shared design system.
- Treat the mobile app as a **thin client** over the existing backend, avoiding business logic duplication.
- Centralize cross-cutting concerns (auth, error handling, offline/sync, theming) at the app shell layer.

## Non-Functional Requirements
**How should the system perform and behave overall?**

- **Performance**
  - Acceptable startup time with offline cache reads and minimal blocking operations.
  - Reasonable network usage thanks to caching and sync strategies.
- **Security**
  - End-to-end usage of JWT and role-based access control.
  - Safe handling of tokens and user data on device.
- **Reliability**
  - Graceful degradation in offline scenarios.
  - Robust error handling and user feedback across features.

