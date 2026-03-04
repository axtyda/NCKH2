---

## phase: requirements
title: Requirements & Problem Understanding
description: Clarify the problem space, gather requirements, and define success criteria

# Requirements & Problem Understanding — Mobile User Auth

## Problem Statement

**What problem are we solving?**

- Mobile users (parking lot customers) currently cannot authenticate against the backend; JWT auth exists only for admins.
- Without a user-facing auth flow, the planned React Native app cannot show personalized data such as parking history, receipts, memberships, or settings.
- The current workaround is operator- or kiosk-driven flows using RFID cards; there is no self-service login tied to a `User` record.

## Goals & Objectives

**What do we want to achieve?**

- Enable end users to register and log in from the mobile app using credentials (email + password as the primary identifier).
- Issue JWTs for non-admin users so the mobile app can call existing protected APIs (`/api/sessions`, `/users/:uid`, `/api/memberships`, etc.).
- Keep auth aligned with existing admin JWT implementation (same secret, same middleware) while introducing a clear `role: "user"` path.
- Maintain security best practices: hashed passwords, limited token lifetime, and minimal data exposure in responses.

**Non-goals (explicitly out of scope for this feature):**

- Social login providers (Google, Apple, etc.).
- Multi-factor authentication (MFA).
- Advanced account management flows (change email, delete account, etc.).
- Full password reset UX (email-based reset, magic links) beyond a basic “enter current + new password” change flow if needed later.

## User Stories & Use Cases

**How will users interact with the solution?**

- As a parking customer, I want to **create an account** in the mobile app so my activity can be linked to a persistent profile.
- As a parking customer, I want to **log in** with my credentials so I can see my sessions, receipts, and membership.
- As a parking customer, I want to **stay logged in** on my phone so I don’t need to re-enter credentials every time (within a safe token lifetime).
- As a parking customer, I want to **log out** from the app to prevent others from accessing my account on a shared device.
- As an operator/admin, I want mobile auth to use the same backend and roles model so authorization remains consistent.

**Critical flows:**

- First-time registration from mobile (including handling of “email already in use”).
- Login with valid credentials (happy path) and invalid credentials (clear error messaging, no information leakage).
- Token persistence on device (e.g. secure storage) and logout (clearing token and navigating to public screens).
- Calling protected APIs with the JWT and handling 401/403 responses gracefully in the app.

## Success Criteria

**How will we know when we're done?**

- Mobile app can obtain a JWT for a normal user via `POST /api/auth/register` and `POST /api/auth/login`.
- Authenticated mobile users can successfully call existing protected endpoints using the issued JWT.
- Passwords are stored hashed in the `User` collection and never returned to clients.
- Token payloads for users correctly set `sub` to the user identifier and `role` to `"user"` (or equivalent non-admin role).
- Automated tests cover happy path and common failure modes (invalid credentials, expired token, missing token).

**Measurable outcomes:**

- For valid credentials, login success rate ≥ 99% in testing (no intermittent backend failures).
- All protected mobile API calls with a valid token succeed with authorization (no unexpected 401/403s) in end-to-end test runs.
- No plain-text passwords or sensitive secrets appear in logs or API responses (verified via tests/log review).

## Constraints & Assumptions

**What limitations do we need to work within?**

- Backend stack is fixed: Node.js, Express, MongoDB, existing JWT middleware (`authenticate`) must be reused.
- Existing admin JWT behavior cannot be broken; tokens for admins and users must coexist.
- Users already exist in the database with fields defined in the `User` model; we will extend or reuse existing `password` handling.
- Login identifiers will support **email, username, and phone number** for flexibility, with email as the primary identifier in UX copy.
- A single `"user"` role is sufficient for mobile app users in this feature; any finer-grained roles (e.g. `"member"`, `"guest"`) will be introduced in future features if needed.
- Token lifetime will be “short-lived but practical” (e.g. hours–days) with the assumption that users may occasionally re-login in v1, and **refresh tokens will be implemented** as part of this feature.
- Password reset / change password flows are **explicitly out of scope** here and will be handled in a dedicated `mobile-user-password-reset` feature with its own requirements.

## Questions & Open Items

**What do we still need to clarify?**

- None at this time; previous open questions have been decided:
  - Identifiers: email, username, and phone number are supported.
  - Roles: `"user"` role is sufficient for this feature.
  - Token model: include refresh tokens in v1.
  - Password reset: pushed to a separate `mobile-user-password-reset` feature.

