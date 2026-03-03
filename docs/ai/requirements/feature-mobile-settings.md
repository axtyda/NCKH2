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

## User Stories & Use Cases
**How will users interact with the solution?**

- As a parking customer, I want to **edit my profile information** (name, phone, email) from the app so operators have up-to-date contact details.
- As a parking customer, I want to **opt in/out of notifications** (e.g. session start/end, membership expiry) from within the app.
- As a parking customer, I want to **change app-specific preferences** like theme and language so the app feels comfortable to use.
- As a parking customer, I want a simple way to **log out** from the app on shared devices.

## Success Criteria
**How will we know when we're done?**

- Mobile app has a `Settings` (or equivalent) screen accessible from main navigation.
- Users can view and update profile information, with changes persisted to the backend (via `/users/:uid`).
- Users can change notification-related and other server-backed preferences and see them reflected on subsequent app launches.
- Local-only settings (e.g. theme) are persisted on device and applied across app sessions.

## Constraints & Assumptions
**What limitations do we need to work within?**

- Backend `User` model and `UserController` already define fields for profile data; we should reuse and only expose a safe subset for editing.
- Some preferences will be added as new server-side fields (e.g. notification opt-ins) and will be limited in scope for v1.
- Full push notification integration is handled by separate features; this settings feature focuses on preference toggles and local state.
- `mobile-user-auth` is a prerequisite so settings can be scoped to the authenticated user.

## Questions & Open Items
**What do we still need to clarify?**

- Exact profile fields allowed to be edited from mobile (e.g. can users change email/username, or is that admin-only?).
- Which preferences must be server-backed vs local-only for v1 (notifications, language, etc.).
- Do we need a separate `/api/user/preferences` endpoint, or can preferences live under the existing `/users/:uid` resource?
- Do we need a “delete account” or “deactivate account” action in settings, or is that out of scope?

