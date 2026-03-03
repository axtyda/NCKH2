---
phase: requirements
title: Requirements & Problem Understanding
description: Clarify the problem space, gather requirements, and define success criteria
---

# Requirements & Problem Understanding — Mobile User Auth

## Problem Statement
**What problem are we solving?**

- Mobile users (parking lot customers) currently cannot authenticate against the backend; JWT auth exists only for admins.
- Without a user-facing auth flow, the planned React Native app cannot show personalized data such as parking history, receipts, memberships, or settings.
- The current workaround is operator- or kiosk-driven flows using RFID cards; there is no self-service login tied to a `User` record.

## Goals & Objectives
**What do we want to achieve?**

- Enable end users to register and log in from the mobile app using credentials (e.g. email/username + password).
- Issue JWTs for non-admin users so the mobile app can call existing protected APIs (`/api/sessions`, `/users/:uid`, `/api/memberships`, etc.).
- Keep auth aligned with existing admin JWT implementation (same secret, same middleware) while introducing a clear `role: "user"` path.
- Maintain security best practices: hashed passwords, limited token lifetime, and minimal data exposure in responses.

## User Stories & Use Cases
**How will users interact with the solution?**

- As a parking customer, I want to **create an account** in the mobile app so my activity can be linked to a persistent profile.
- As a parking customer, I want to **log in** with my credentials so I can see my sessions, receipts, and membership.
- As a parking customer, I want to **stay logged in** on my phone so I don’t need to re-enter credentials every time (within a safe token lifetime).
- As a parking customer, I want to **log out** from the app to prevent others from accessing my account on a shared device.
- As an operator/admin, I want mobile auth to use the same backend and roles model so authorization remains consistent.

## Success Criteria
**How will we know when we're done?**

- Mobile app can obtain a JWT for a normal user via `POST /api/auth/login` and `POST /api/auth/register`.
- Authenticated mobile users can successfully call existing protected endpoints using the issued JWT.
- Passwords are stored hashed in the `User` collection and never returned to clients.
- Token payloads for users correctly set `sub` to the user identifier and `role` to `"user"` (or equivalent non-admin role).
- Automated tests cover happy path and common failure modes (invalid credentials, expired token, missing token).

## Constraints & Assumptions
**What limitations do we need to work within?**

- Backend stack is fixed: Node.js, Express, MongoDB, existing JWT middleware (`authenticate`) must be reused.
- Existing admin JWT behavior cannot be broken; tokens for admins and users must coexist.
- Users already exist in the database with fields defined in `User` model; we will extend or reuse existing `password` handling.
- Initial scope targets username/email + password; social login and MFA are out of scope for this feature.

## Questions & Open Items
**What do we still need to clarify?**

- Exact credential type for login: email, username, or both?
- Do we need separate roles (e.g. `"user"`, `"member"`, `"guest"`) for app users, or is a single `"user"` role sufficient?
- Should we implement refresh tokens now, or accept short-lived access tokens with re-login for the first version?
- Do we need password reset / change password flows in the mobile app as part of this feature or as a separate one?

