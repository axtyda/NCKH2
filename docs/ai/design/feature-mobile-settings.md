---
phase: design
title: System Design & Architecture
description: Define the technical architecture, components, and data models
---

# System Design & Architecture — Mobile Settings

## Architecture Overview
**What is the high-level system structure?**

- React Native mobile client presents a `Settings` area that reads and writes:
  - User profile and server-backed preferences via the existing **`/users/:uid`** resource only (GET for read, PUT for update). No separate preferences endpoint for v1.
  - Local-only app settings stored on-device (e.g. theme, language override).

```mermaid
graph TD
  MobileApp["React Native App"] -->|HTTPS + JWT| UserAPI["/users/:uid (GET/PUT)"]
  MobileApp --> LocalStorage["Local Settings Store (AsyncStorage/MMKV)"]
  UserAPI --> Authz["Self-update authz (uid match + allowlist)"]
  Authz --> UserController["UserController"]
  UserController --> UserModel["User Model (profile + preferences)"]
```

- **Key responsibilities**
  - Mobile app: provide a unified UI for account and app settings; call GET/PUT `/users/:uid` for the authenticated user only.
  - Backend: enforce **self-update** (allow GET/PUT when `req.user.id === uid` with a field allowlist); own profile and server-backed preferences on the User resource; never return password/hash.

## Data Models
**What data do we need to manage?**

- **User profile (backend; existing + editable subset)**
  - `user_id`, `user_name`, `profile` (full_name, email, phone, …), `password` (hashed). Editable by self via allowlist: `profile.full_name`, `profile.email`, `profile.phone`, `password` (with current-password check). `user_name` is read-only for self in v1 (admin-only to change). See requirements "Editable profile subset."

- **User preferences (server-backed; v1 on User model only)**
  - Stored on the same User document (e.g. `preferences` sub-document or top-level fields). v1 scope: **notification toggles only**, e.g.:
    - `notify_session_start` (boolean)
    - `notify_session_end` (boolean)
    - `notify_membership_expiry` (boolean)
  - **Language** and **theme** are **local-only** for v1 (not stored on backend).

- **Local-only app settings (mobile)**
  - `theme` (e.g. `light` | `dark` | `system`)
  - `language` override (device-only for v1).

## API Design
**How do components communicate?**

- **Endpoints used by mobile (v1: no separate preferences endpoint)**
  - **GET /users/:uid**
    - **Authorization:** `authenticate` and (`req.user.role === 'admin'` OR `req.user.id === uid`). The authenticated user can read their own document; admins can read any user.
    - Returns profile and server-backed preferences; **never** return `password` or hash.
  - **PUT /users/:uid**
    - **Authorization:** `authenticate` and (`req.user.role === 'admin'` OR `req.user.id === uid`). For **self-update** (`req.user.id === uid`), only the **field allowlist** is applied; admins keep existing semantics.
    - **Self-update allowlist:** `profile.full_name`, `profile.email`, `profile.phone`, `password` (require current password and validate before updating hash), and the `preferences` object (notification toggles). No `user_name`, `membership_plan`, `rfid_cards`, or other sensitive fields. Audit log records all updates.
    - Profile and preferences are updated via this single endpoint.

## Component Breakdown
**What are the major building blocks?**

- **Backend**
  - **Authz middleware (new or extended):** Allow GET/PUT `/users/:uid` when `req.user.id === uid` (in addition to existing admin path). Apply **allowlist** for self-update (profile subset + preferences); reject disallowed fields and sensitive fields.
  - `UserController` (existing, extended): profile and preferences read/update; ensure GET response omits password; audit log for updates.
  - User model: add `preferences` sub-document (or equivalent) for notification toggles. Validation for profile fields and preferences.

- **Mobile**
  - API helpers: `getUserProfile(uid)`, `updateUserProfile(uid, payload)` — both use GET/PUT `/users/:uid`; payload for update includes only allowlisted profile fields and/or preferences.
  - Screens: `SettingsScreen` (root: Profile, App Settings, About, Logout), `ProfileScreen` (view/edit profile), `AppSettingsScreen` (theme, language, notification toggles).
  - Local settings storage (e.g. AsyncStorage/MMKV) for theme and language only.

## Design Decisions
**Why did we choose this approach?**

- **Self-update on same resource:** Allow GET/PUT `/users/:uid` when `req.user.id === uid` with a strict **field allowlist** instead of a dedicated `/api/me` or `/api/user/profile`. Keeps one set of routes and centralizes authz; admins continue to use the same endpoint with existing admin-only checks.
- **Preferences on User for v1:** Store notification toggles on the User document and expose via GET/PUT `/users/:uid`; **no** separate `/api/user/preferences` endpoint for v1. Reduces new surface area and reuses existing audit/validation.
- Reuse existing `User` resource for profile (and v1 preferences) instead of adding a separate account API.
- Clear separation: **profile** (identity/contact, backend); **server-backed preferences** (notification toggles only in v1); **client-only** (theme, language in v1).
- Minimal v1 scope with room to add more preferences or a dedicated preferences API later if needed.

## Non-Functional Requirements
**How should the system perform?**

- **Performance:** Reading and updating profile/preferences are simple document operations; keep responses fast.
- **Security**
  - Only the authenticated user can **read and update** their own profile and preferences. Enforced by **self-update rule:** GET/PUT `/users/:uid` allowed when `req.user.id === uid`; PUT restricted to **allowlist** (profile subset, password with current-password check, preferences). Sensitive fields (`membership_plan`, `rfid_cards`, roles, internal flags) are not in the allowlist.
  - Password and hash are never returned in API responses.
- **Reliability:** Profile and preference updates are atomic per request; audit logging records updates for traceability.

