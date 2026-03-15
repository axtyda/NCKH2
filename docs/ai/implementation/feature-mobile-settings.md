---
phase: implementation
title: Implementation Guide
description: Technical implementation notes, patterns, and code guidelines
---

# Implementation Guide — Mobile Settings

## Development Setup
**How do we get started?**

- Ensure `mobile-user-auth` is implemented so the app has a reliable user identity and JWT.
- Confirm backend profile APIs work as expected:
  - `GET /users/:uid`
  - `PUT /users/:uid` for allowed fields.
- Implement any necessary endpoints for user preferences if not piggybacking on user updates.

## Code Structure
**How is the code organized?**

- Backend:
  - Keep profile update logic in `UserController`, with explicit allowlists for editable fields.
  - Implement preferences handler either:
    - As part of `UserController`, or
    - In a small dedicated controller mounted at `/api/user/preferences`.
- Mobile:
  - `src/api/user.ts` — profile and preferences API wrappers.
  - `src/screens/settings/SettingsScreen.tsx`.
  - `src/screens/settings/ProfileScreen.tsx`.
  - `src/screens/settings/AppSettingsScreen.tsx`.
  - `src/store/settingsStore.ts` or equivalent hook for local settings state.

## Implementation Notes
**Key technical details to remember:**

- **Profile updates**
  - Only allow updates to safe fields (e.g. `profile.full_name`, `profile.phone`).
  - Consider separate flows for sensitive changes (email/username) if needed later.
  - Strip or ignore incoming fields that are not allowed.

- **Preferences**
  - Decide on representation (nested under `User` or separate collection).
  - Keep the payload small and focused (booleans, simple enums).
  - Map preferences to concrete behaviors in notification or other modules later.

- **Client-only settings**
  - Persist simple settings (theme, language) with a local storage solution.
  - Apply them as early as possible in app initialization.

## Integration Points
**How do pieces connect?**

- Settings screens consume the same user identity and auth token used by other mobile features.
- Profile data updates must be reflected across the app (e.g. user name in headers) after a successful save.
- Notification-related settings will eventually feed into any push notification registration and filtering logic.

## Error Handling
**How do we handle failures?**

- For profile/preferences updates, display inline errors and keep unsaved changes in the form so the user can adjust and retry.
- Distinguish between validation errors (400) and server errors (5xx) when surfacing messages.

## Performance Considerations
**How do we keep it fast?**

- Profile and preferences operations are low frequency and light; avoid unnecessary repeated loads by caching data for the session.

## Security Notes
**What security measures are in place?**

- Strict allowlist for editable fields on backend.
- JWT-based authorization ensuring users can only access their own settings.
- No exposure of sensitive internal properties in responses.

---

## Implementation check (vs design & requirements)

**Last checked:** 2025-03-15 (updated after removing username from self-update.)

### Design/requirements alignment

- **API:** GET/PUT `/users/:uid` only; no separate preferences endpoint. Implemented.
- **Authz:** GET/PUT allowed when `req.user.id === uid` or admin (`allowSelfOrAdminUser`). Implemented.
- **Allowlist:** Self-update limited to profile subset (full_name, email, phone), password (with current_password), preferences. **user_name is not in the allowlist** (product decision: users cannot change username from settings). Implemented in UserController; profile screen has no username field.
- **Password:** Never returned in GET or PUT response; current_password required for password change. Implemented.
- **Preferences:** On User model (notify_session_start, notify_session_end, notify_membership_expiry). Implemented.
- **Local settings:** Theme and language stored on device (AsyncStorage); theme applied at root; storage errors handled (best-effort, no crash). Implemented.
- **Screens:** Settings entry (Profile, App settings), Profile edit, App settings (notifications + theme + language). Implemented; design also mentioned About and Logout on root—Logout is on Account tab; About deferred.

### Gaps / follow-ups

- **Error handling:** Implementation guide asks for inline errors and retry; profile screen shows error string but no explicit retry CTA. Phase 3.
- **Tests:** Backend and mobile tests in place (users.selfUpdate.integration.test.js, api/user.test.ts, lib/localSettings.test.ts).
- **Optional:** GET `/users` (list) is authenticated but not admin-only; consider restricting if list should be admin-only.
- **Optional:** About screen or link from Settings root if product wants it.

