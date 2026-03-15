---
phase: planning
title: Project Planning & Task Breakdown
description: Break down work into actionable tasks and estimate timeline
---

# Project Planning & Task Breakdown — Mobile Settings

## Milestones
**What are the major checkpoints?**

- [ ] Milestone 1: Backend profile/preferences surfaces reviewed and extended as needed (self-update authz, preferences on User, allowlist).
- [ ] Milestone 2: Mobile settings screens (profile + app settings) implemented.
- [ ] Milestone 3: Settings behavior tested end-to-end, including offline behavior for local settings.

## Progress & Status (last updated)
**Reconciled with requirements (`feature-mobile-settings.md`), design (`feature-mobile-settings.md`), and current codebase.**

| Group | Task | Note |
|-------|------|------|
| **Done** | Requirements and design for mobile-settings | Self-update (PUT when req.user.id === uid + allowlist), preferences on User, no separate `/api/user/preferences`; editable subset and v1 preferences defined. |
| **Done** | Decide preferences location | On User resource; GET/PUT `/users/:uid` only for v1. |
| **Done** | Document allowed update fields and API contracts | In requirements (Editable profile subset) and design (API Design, allowlist). |
| **Done** | Mobile: API helpers and Settings screens | api/user.ts (getUserProfile, updateUserProfile); app/settings/ (index, profile, app); Account tab links to /settings. |
| **Blocked** | — | None. |
| **Done** | Backend: self-update authz for GET/PUT `/users/:uid` | allowSelfOrAdminUser middleware; GET/PUT allow when req.user.id === uid or admin. |
| **Done** | Backend: add `preferences` to User model | PreferencesSchema with notify_session_start, notify_session_end, notify_membership_expiry. |
| **Done** | Backend: allowlist and audit in UserController | SELF_UPDATE_ALLOWED, SELF_PROFILE_KEYS; password change requires current_password; GET/PUT response omits password; audit unchanged. |
| **Done** | Mobile: local persistence for theme/language | lib/localSettings.ts (AsyncStorage); useLocalSettings + LocalSettingsContext; theme applied at root and in App settings screen. |
| **Done** | Restrict GET `/users/:uid` to self or admin | Enforced via allowSelfOrAdminUser. |

## Task Breakdown
**What specific work needs to be done?**

### Phase 1: Backend/API Readiness
- [x] Review `User` model and `UserController`; define editable profile subset and preferences location (done in requirements & design).
- [x] Decide whether preferences live under `User` or a new endpoint → **on User**, no separate `/api/user/preferences` for v1.
- [x] Implement self-read/self-update authorization: allow GET/PUT `/users/:uid` when `req.user.id === uid`; restrict GET to self or admin; apply allowlist for self PUT (profile subset, password with current-password check, preferences).
- [x] Add `preferences` sub-document (or equivalent) to User model for notification toggles; extend UserController to read/write and enforce allowlist; ensure GET response omits password; audit log updates.
- [x] Document allowed update fields and API contracts (requirements + design).

### Phase 2: Mobile UI & Integration
- [x] Implement API functions for profile/preferences: `getUserProfile(uid)`, `updateUserProfile(uid, payload)` using GET/PUT `/users/:uid`.
- [x] Build settings entry (e.g. extend `Account` tab or add `SettingsScreen`) with navigation to profile and app settings.
- [x] Build profile edit screen with allowlisted fields (name, email, phone, username, password with current-password flow) and validation.
- [x] Build app settings screen: client-only (theme, language) and server-backed notification toggles.

### Phase 3: Integration, Offline & Polish
- [x] Persist client-only settings (theme, language) locally and apply at app startup.
- [ ] Handle profile/preferences update errors gracefully with retry options.
- [x] Logout entry point (Account tab has link to modal with Sign out; ensure it clears auth and sensitive local data when fully wired).
- [ ] Polish UI to align with design system and consistency with other app sections.

## Dependencies
**What needs to happen in what order?**

- `mobile-user-auth` is implemented; settings can be scoped to logged-in users.
- Backend self-update and preferences on User must be in place before wiring server-backed toggles and profile edit on mobile.

## Timeline & Estimates
**When will things be done?**

- Phase 1: 0.5–1 day (analysis, decisions, minor backend additions).
- Phase 2: 1–1.5 days (screens and integration).
- Phase 3: 0.5–1 day (offline behavior, logout, UX polish).

## Risks & Mitigation
**What could go wrong?**

- **Risk:** Overexposing sensitive fields via profile updates.  
  - **Mitigation:** Strictly whitelist editable fields, following patterns from existing user APIs.
- **Risk:** Confusion between client-only and server-backed settings.  
  - **Mitigation:** Keep clear separation in code and UX; document sources of truth.
- **Risk:** Settings changes not reflecting quickly across the app.  
  - **Mitigation:** Centralize settings state and ensure key screens subscribe to changes.

## Resources Needed
**What do we need to succeed?**

- Backend engineer to adjust and/or extend profile/preferences APIs.
- Mobile developer to build the settings screens and state management.
- Test users with various profiles and notification needs.

---

## Next steps (suggested)
1. **QA:** Run `/check-implementation` and add tests for backend self-update and mobile settings; validate logout clears auth and local sensitive data.
2. **Phase 3:** Handle profile/preferences update errors with retry/inline messages; polish UI (design system, TextInput theming).

## Summary (for planning doc)
Backend: self-read/self-update for GET/PUT `/users/:uid` (allowSelfOrAdminUser), preferences on User model, allowlist and password change with current_password, GET omits password. Mobile: api/user.ts (getUserProfile, updateUserProfile), app/settings (index, profile, app), Account → Settings link, local theme/language (AsyncStorage + LocalSettingsContext) applied at root. Remaining: Phase 3 error handling and UI polish; QA and tests.

