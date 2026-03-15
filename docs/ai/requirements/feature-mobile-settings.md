---
phase: requirements
title: Requirements & Problem Understanding
description: Clarify the problem space, gather requirements, and define success criteria
---

# Requirements & Problem Understanding — Mobile Settings

## Problem Statement
**What problem are we solving?**

- Mobile users currently have no centralized place to view and manage their profile and app-level preferences.
- Without a dedicated settings experience, users cannot easily update personal information, control notification preferences, or adjust app behavior (e.g. theme, language) from their device.
- Some settings may need to be stored server-side (e.g. notification opt-ins) while others are purely client-side (e.g. theme), but there is no clear structure yet.

## Goals & Objectives
**What do we want to achieve?**

- Provide a `Settings` area in the mobile app that lets users:
  - View and edit their profile information (e.g. name, email, phone).
  - Manage app preferences (e.g. notifications, language, theme).
- Cleanly separate **server-backed preferences** (affecting backend behavior) from **local-only settings**.
- Ensure consistency between what the backend knows about a user (profile, notification preferences) and what the app displays.
- **Self-update only:** Authenticated mobile users can update **only their own** profile and preferences. The backend allows `PUT /users/:uid` when `req.user.id === uid` (same as the authenticated user), with a **field allowlist**; admins continue to use the same endpoint with existing admin-only authorization. No separate “me” or profile endpoint is required for v1.

**Non-goals (explicitly out of scope for this feature):**
- Full push notification delivery implementation (handled by separate features).
- Social login, MFA, or advanced account recovery.
- Full account deletion/deactivation flow unless explicitly added to scope (see Open Items).

## User Stories & Use Cases
**How will users interact with the solution?**

- As a parking customer, I want to **edit my profile information** (name, phone, email) from the app so operators have up-to-date contact details.
- As a parking customer, I want to **opt in/out of notifications** (e.g. session start/end, membership expiry) from within the app.
- As a parking customer, I want to **change app-specific preferences** like theme and language so the app feels comfortable to use.
- As a parking customer, I want a simple way to **log out** from the app on shared devices.

## Success Criteria
**How will we know when we're done?**

- Mobile app has a `Settings` (or equivalent) screen accessible from main navigation.
- Users can view and update their own profile information, with changes persisted to the backend via `PUT /users/:uid` when authenticated as that user (self-update with field allowlist).
- Users can change notification-related and other server-backed preferences and see them reflected on subsequent app launches.
- Local-only settings (e.g. theme) are persisted on device and applied across app sessions.

## Constraints & Assumptions
**What limitations do we need to work within?**

- Backend `User` model and `UserController` already define fields for profile data; we reuse them and expose only the **editable profile subset** (see below) for self-update.
- **Server-backed preferences** for v1: stored on the same resource as the user (e.g. new fields or a `preferences` sub-object on the User model), exposed via the existing `/users/:uid` resource (GET/PUT). No separate `/api/user/preferences` endpoint for v1. v1 server-backed preferences are limited to **notification toggles** (e.g. notify on session start/end, notify on membership expiry); **language** and **theme** remain **local-only** on the device to keep backend and i18n scope minimal.
- Full push notification integration is handled by separate features; this settings feature focuses on preference toggles and local state.
- `mobile-user-auth` is a prerequisite so settings can be scoped to the authenticated user.

## Editable profile subset (self-update allowlist)
**Fields that the mobile app may send when a user updates their own profile via `PUT /users/:uid` (req.user.id === uid):**

- **Name:** Only `profile.full_name` (filter: no other profile identity fields editable from mobile in v1; e.g. address, sex, date_of_birth can remain admin-only or out of scope).
- **Email:** `profile.email` — allowed; backend must enforce uniqueness and format validation; email verification (e.g. confirm-by-link) is out of scope for v1 but may be added later.
- **Phone:** `profile.phone` — allowed; used for contact; backend validates format/uniqueness as per existing model.
- **Username:** `user_name` — **not** editable by the user from mobile in v1; admin-only. Users can view but not change username in settings.
- **Password:** `password` — allowed for self-update; **recommendation:** require the client to send current password (or a dedicated "change password" flow) and validate before applying the new hash; do not return the password or hash in API responses.

**Recommendation:** For v1, do not allow mobile self-update of `user_name`, `membership_plan`, `rfid_cards`, or sensitive profile fields beyond the list above; keep existing admin-only semantics for those. Audit logging should record self-updates the same way as admin updates for traceability.

## Questions & Open Items
**What do we still need to clarify?**

- Do we need a "delete account" or "deactivate account" action in settings, or is that out of scope for v1?

