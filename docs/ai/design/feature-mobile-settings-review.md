# Design Review — Mobile Settings

**Reviewed:** `docs/ai/design/feature-mobile-settings.md`  
**Template:** `docs/ai/design/README.md`  
**Requirements:** `docs/ai/requirements/feature-mobile-settings.md`  
**Command:** `/review-design`

---

## 1. Summary

### Architecture overview
- Mobile app has a Settings area that reads/writes profile and preferences via existing User API and stores local-only settings on device.
- **Update applied:** For v1, server-backed preferences live on the User resource; no separate `/api/user/preferences` endpoint. Diagram and text updated to reflect single resource (GET/PUT `/users/:uid`) plus local storage.

### Key components and responsibilities
- **Mobile:** SettingsScreen, ProfileScreen, AppSettingsScreen; API helpers (getUserProfile, updateUserProfile); local settings store (AsyncStorage/MMKV).
- **Backend:** UserController (extended for self-update authz and field allowlist); User model (profile + preferences sub-object for v1); validation layer for editable fields.

### Technology choices and rationale
- Reuse existing User resource and Express routes; JWT from mobile-user-auth; local storage for theme/language. No new backend framework or DB.

### Data models and relationships
- **User (backend):** profile (full_name, email, phone, …), user_name, password (hashed); **new for v1:** preferences sub-document (notification toggles only). Profile and preferences updated via same GET/PUT.
- **Local (mobile):** theme, language override. No server-backed language/theme for v1.

### API / interface contracts
- **GET /users/:uid** — Allowed when `authenticate` and (`req.user.role === 'admin'` OR `req.user.id === uid`). Returns user document (profile, preferences); password/hash never returned.
- **PUT /users/:uid** — Allowed when `authenticate` and (admin OR `req.user.id === uid`). For self-update: only allowlist (profile.full_name, profile.email, profile.phone, user_name, password with current-password check, preferences). Admin can update full allowed set. Audit log records updates.
- No separate preferences endpoint for v1.

### Major design decisions and trade-offs
- **Self-update on same resource:** Allow PUT (and GET) when `req.user.id === uid` with a strict allowlist instead of a dedicated /api/me or /api/user/profile; avoids new routes and keeps authz in one place.
- **Preferences on User:** Store notification toggles on User model (sub-document) and expose via GET/PUT /users/:uid; no `/api/user/preferences` for v1 to limit scope and reuse existing audit/validation.

### Non-functional requirements
- Only the authenticated user can read/update their own profile and preferences (enforced by uid match and allowlist).
- Sensitive fields (membership_plan, rfid_cards, internal flags) not in allowlist; password change requires current password.
- Profile/preference updates atomic per request; audit logging for traceability.

---

## 2. Inconsistencies fixed (design doc updated)

| Issue | Requirement | Design (before) | Change made |
|-------|-------------|-----------------|-------------|
| Preferences endpoint | No separate `/api/user/preferences` for v1 | Diagram and text showed optional PrefsAPI | Removed optional endpoint; preferences on User only |
| Server-backed preferences | Notification toggles only; language/theme local | Design mentioned optional preferred_language | v1 preferences = notification toggles only; language/theme local-only |
| Self-update and allowlist | PUT /users/:uid when req.user.id === uid with allowlist | Not specified | Documented self-read/self-update rules and allowlist (profile + password + preferences) |
| GET /users/:uid | User must read own profile | Not specified | Documented GET allowed for self (req.user.id === uid) and admin |

---

## 3. Diagram and section updates

- **Mermaid diagram:** Now shows MobileApp → UserAPI (`/users/:uid`) and LocalStorage only; removed PrefsAPI and PrefsHandler.
- **Data models:** preferences on User with v1 fields (e.g. notify_session_start, notify_session_end, notify_membership_expiry); removed server-backed preferred_language for v1.
- **API Design:** Self-read/self-update rules, allowlist summary, and note that preferences are part of User payload.
- **Component breakdown:** UserController extended for self-update and preferences; no separate preferences handler/endpoint for v1.
- **Design decisions:** Added self-update (same resource, uid match + allowlist) and preferences-on-User for v1.

---

## 4. Next command guidance

- **Requirements:** No gaps identified; design aligns with current requirements.
- **Next step:** Proceed to **`/execute-plan`** (or create/update a planning doc such as `docs/ai/planning/feature-mobile-settings.md` if not present) to implement backend self-update authorization, User preferences schema, and mobile Settings UI.
