# Requirements Review — Mobile Settings

**Reviewed:** `docs/ai/requirements/feature-mobile-settings.md`  
**Template:** `docs/ai/requirements/README.md`  
**Command:** `/review-requirements` @feature-mobile-settings.md

---

## 1. Summary

### Core problem and affected users
- **Problem:** Mobile users have no single place to view/edit profile and app preferences; server-backed vs local-only settings are undefined.
- **Affected:** Parking customers using the mobile app who need to update profile (name, email, phone), notification preferences, and local options (theme, language, logout).

### Goals, non-goals, success criteria
- **Goals:** Settings area for profile edit, app preferences, clear split between server-backed and local-only settings, consistency with backend user data.
- **Non-goals:** Not explicitly listed in the doc; implied out-of-scope: full push implementation (handled elsewhere), delete/deactivate account (open question).
- **Success criteria:** Settings in main nav; profile updates persisted via `/users/:uid`; server-backed preferences reflected on relaunch; local settings persisted on device.

### Primary user stories and critical flows
- Edit profile (name, phone, email) for operator contact.
- Opt in/out of notifications (session start/end, membership expiry).
- Change app preferences (theme, language).
- Log out on shared devices.

### Constraints, assumptions, open questions
- **Constraints:** Reuse User model/UserController; limit new server-side prefs for v1; full push is separate; `mobile-user-auth` is prerequisite.
- **Assumptions:** Backend can store and expose a “safe subset” of profile + preferences.
- **Open questions:** Editable profile fields (email/username policy); server vs local for v1 prefs; single `/users/:uid` vs `/api/user/preferences`; delete/deactivate account in scope or not.

---

## 2. Template alignment

| Section | Template | Feature doc | Notes |
|--------|----------|-------------|--------|
| Problem Statement | ✓ | ✓ | Good: current situation, pain, lack of structure. Could add “who is affected” explicitly. |
| Goals & Objectives | Primary + Non-goals | Goals only | **Gap:** Non-goals not stated (e.g. no MFA, no social login, no full push in this feature). |
| User Stories & Use Cases | User type, action, benefit; key workflows; edge cases | ✓ Stories | Edge cases (e.g. offline, validation errors) not called out. |
| Success Criteria | Measurable outcomes; acceptance; perf if applicable | ✓ | No performance benchmarks; acceptable for v1. |
| Constraints & Assumptions | Technical, business, time/budget; assumptions | ✓ | Clear. |
| Questions & Open Items | Unresolved; stakeholder input; research | ✓ | Four concrete questions. |

**Verdict:** Structure matches template. Main omissions: explicit **non-goals** and optional **edge cases** in user stories.

---

## 3. Gaps and contradictions

### 3.1 Backend authorization vs “profile via `/users/:uid`”
- **Requirement:** “Users can view and update profile information, with changes persisted to the backend (via `/users/:uid`).”
- **Current backend:** `GET /users/:uid` and `PUT /users/:uid` are behind `authenticate` and **`requireAdmin`** (see `backend/routes/users.js`). So only admins can update any user; a logged-in mobile user cannot update their own profile with the current API.
- **Contradiction:** Requirements assume self-service profile update via `/users/:uid`; implementation does not allow it.
- **Needed:** Either (a) add a **self-update** rule: e.g. allow `PUT /users/:uid` when `req.user.id === uid` and restrict to a safe subset of fields (profile, no password without re-auth), or (b) introduce a dedicated endpoint (e.g. `GET/PATCH /api/me` or `/api/user/profile`) that only updates the authenticated user. Design doc should specify which approach and how it fits with existing `UserController` and audit logging.

### 3.2 User model: profile vs preferences
- **Requirement:** “Server-backed preferences” (e.g. notification opt-ins) and “local-only” (e.g. theme).
- **Current backend:** `User` has `profile` (full_name, phone, email, address, sex, date_of_birth). There are **no** preference fields (e.g. `notify_session_start`, `notify_membership_expiry`, `language`) in the model.
- **Gap:** Requirements don’t list which server-backed preferences exist in v1 nor where they live (same resource as profile vs separate `/api/user/preferences`). Open questions already mention this; design should resolve it (e.g. add fields to User vs new collection/endpoint).

### 3.3 Editable profile subset
- **Requirement:** “View and edit their profile information (e.g. name, email, phone).”
- **Current backend:** `UPDATE_ALLOWED` in UserController includes `profile`, `user_name`, `password`, `guest_type`. So in principle the whole profile (and user_name, password) is updatable at API level; business rules (e.g. can user change email?) are not specified.
- **Gap:** Requirements list “exact profile fields allowed to be edited from mobile” as an open question. Design should define the **safe subset** (e.g. profile.full_name, profile.phone, profile.email with optional email-verification flow) and whether `user_name`/password are editable from settings (mobile-user-auth mentions “change password” as possible later).

### 3.4 Logout
- **Requirement:** “Simple way to log out from the app on shared devices.”
- **Alignment:** Logout is client-side (clear token/session); no backend change required. Consistent with mobile-user-auth. No gap.

---

## 4. Suggested clarifications

1. **Non-goals:** Add a short “Non-goals” under Goals & Objectives, e.g.: “Full push notification delivery implementation; social login; MFA; full account deletion/deactivation flow (to be decided).”
2. **Self-service profile update:** State explicitly that “authenticated mobile user can update **only their own** profile (and optionally preferences) via the API,” and that design will specify whether this is same resource with authz rules or a dedicated “me”/profile endpoint.
3. **v1 preferences:** In Constraints or Open Items, narrow to a minimal v1 set, e.g. “For v1, server-backed preferences are limited to: [e.g. notify_session_start, notify_membership_expiry] if any; language/theme are local-only.”
4. **Account actions:** Resolve “delete account / deactivate account” in open questions: either “Out of scope for v1” or “In scope with the following behavior: …”.
5. **Edge cases (optional):** Add one line under User Stories, e.g. “Offline: profile/preference edits are applied when back online; validation errors (e.g. duplicate email) are shown clearly.”

---

## 5. Reusable knowledge (memory)

If the team agrees on the following, consider storing for future features:

- **Mobile self-service profile:** “Mobile settings feature requires authenticated users to update only their own profile. Backend currently exposes PUT /users/:uid as admin-only; design must add either self-update authorization (req.user.id === uid) with field allowlist or a dedicated /api/me or /api/user/profile endpoint.”
- **Server vs local preferences:** “Mobile app preferences: server-backed (e.g. notification toggles) stored in backend and synced on launch; local-only (e.g. theme, language) stored on device only. v1 scope and exact fields to be defined in feature-mobile-settings design.”

*(Use `npx ai-devkit@latest memory store ...` with the above or similar if the team adopts these conventions.)*

---

## 6. Next command guidance

- **Fundamentals:** Problem, goals, user stories, and success criteria are present and coherent. The main blocker for implementation is **authorization and API shape** (self-update vs dedicated endpoint) and **preference model** (where and which server-backed prefs for v1).
- **Recommendation:** Treat requirements as **sufficient to proceed**. Add the suggested clarifications (especially non-goals and self-service update) and resolve open questions in the requirements doc or in design.
- **Next step:** Run **`/review-design`** for mobile settings. If no design doc exists yet, create one (e.g. `docs/ai/design/feature-mobile-settings.md`) that:
  - Defines how mobile users get read/update access to their own profile (self-update vs `/api/me` or similar).
  - Defines where server-backed preferences live (User fields vs separate endpoint) and which ones are in v1.
  - Clarifies editable profile subset and any email/username/password rules.
