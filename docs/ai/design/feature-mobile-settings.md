---
phase: design
title: System Design & Architecture
description: Define the technical architecture, components, and data models
---

# System Design & Architecture — Mobile Settings

## Architecture Overview
**What is the high-level system structure?**

- React Native mobile client presents a `Settings` area that reads and writes:
  - User profile data via existing `User` APIs.
  - Server-backed preferences (e.g. notification toggles) via either extended `User` fields or a dedicated preferences endpoint.
  - Local-only app settings stored on-device (e.g. theme, language override).

```mermaid
graph TD
  MobileApp["React Native App"] -->|HTTPS + JWT| UserAPI["/users/:uid"]
  MobileApp --> PrefsAPI["/api/user/preferences (optional new)"]
  MobileApp --> LocalStorage["Local Settings Store (AsyncStorage/MMKV)"]
  UserAPI --> UserController["UserController"]
  PrefsAPI --> PrefsHandler["Preferences Handler (controller/service)"]
```

- **Key responsibilities**
  - Mobile app: provide a unified UI for account and app settings.
  - Backend: own persistent profile data and any server-backed preferences that affect notifications or other system behavior.

## Data Models
**What data do we need to manage?**

- **User profile (backend)**
  - `user_id`
  - `user_name` (may or may not be editable)
  - `profile`:
    - `email`
    - `full_name`
    - `phone`
    - Other non-sensitive user metadata as appropriate.

- **User preferences (server-backed; optional)**
  - `notifications`:
    - `session_updates` (boolean)
    - `membership_updates` (boolean)
  - Optional: `preferred_language`, `preferred_lot` etc.

- **Local-only app settings (mobile)**
  - `theme` (e.g. `light` | `dark` | `system`)
  - Local `language` override if not driven exclusively by backend.

## API Design
**How do components communicate?**

- **Existing endpoints used by mobile**
  - `GET /users/:uid`
    - Returns profile and potentially user preferences.
  - `PUT /users/:uid`
    - Updates safe, allowed profile fields (and possibly preferences if these live on user).

- **Optional new endpoint for preferences**
  - `GET /api/user/preferences`
    - Returns server-backed preferences for the authenticated user.
  - `PUT /api/user/preferences`
    - Updates these preferences.
  - Alternatively, this can be folded into `GET/PUT /users/:uid` if that’s simpler and consistent with existing design.

## Component Breakdown
**What are the major building blocks?**

- **Backend**
  - `UserController` (existing) for profile reading/updating.
  - New preferences handler or extended user controller logic for preferences.
  - Validation layer to enforce which fields are editable from mobile.

- **Mobile**
  - API:
    - `getUserProfile(uid)`
    - `updateUserProfile(uid, payload)`
    - Optionally: `getUserPreferences()`, `updateUserPreferences(payload)`.
  - Screens:
    - `SettingsScreen` — root, listing sections (Profile, App Settings, About, Logout).
    - `ProfileScreen` — view/edit profile fields.
    - `AppSettingsScreen` — theme, language, notifications toggles.
  - Local settings storage module to persist app-only settings.

## Design Decisions
**Why did we choose this approach?**

- Reuse existing `User` resource for profile data instead of adding a separate account API.
- Keep a clear line between:
  - Profile (identity and contact info, always backend-owned).
  - Server-backed preferences (impact how backend behaves, e.g. notifications).
  - Client-only settings (UI/UX only).
- Keep the initial scope minimal while leaving room to extend with more settings over time.

## Non-Functional Requirements
**How should the system perform?**

- **Performance**
  - Reading and updating profile/preferences involves simple document operations and should be fast.
- **Security**
  - Only the authenticated user can update their own profile and preferences.
  - Sensitive fields (password, roles, internal flags) must not be editable via settings.
- **Reliability**
  - Profile and preference updates should be atomic per request; partial updates should be well-defined.

