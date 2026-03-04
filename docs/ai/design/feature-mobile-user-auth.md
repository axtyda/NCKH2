---
phase: design
title: System Design & Architecture
description: Define the technical architecture, components, and data models
---

# System Design & Architecture — Mobile User Auth

## Architecture Overview
**What is the high-level system structure?**

- React Native mobile client talks to the existing Express backend over HTTPS.
- Backend issues JWTs for both admins and mobile users using a shared `jwt_secret`, and the existing `authenticate` middleware validates all tokens.
- Mobile client stores the user token securely and attaches it to API requests that require authentication.

```mermaid
graph TD
  MobileApp["React Native App"] -->|HTTPS + JWT| API["Express Backend (/api)"]
  API --> AuthController["AuthController (users)"]
  API --> AdminController["AdminController (existing)"]
  API --> SessionModule["Session Module (/api/sessions)"]
  API --> UserModule["UserController (/users)"]
  AuthController --> UserModel["User Model (MongoDB)"]
  AdminController --> AdminModel["Admin Model (MongoDB)"]
```

- **Key responsibilities**
  - Mobile app: collect credentials, call login/register endpoints, persist token, and manage auth state.
  - AuthController: user login/register endpoints, password hashing/verification, JWT issuance for non-admin users.
  - Middleware `authenticate`: validate token, attach `{ id, role }` to `req.user` for downstream authorization.

## Data Models
**What data do we need to manage?**

- **User model (existing; extended for auth)**
  - `user_id` (string, stable ID used as JWT `sub`)
  - `user_name` (string, unique; one of several login identifiers)
  - `profile` (object, contains at least `email`, name, phone; all may be used as identifiers)
  - `password` (string, **hashed**; ensure pre-save hook hashes on change)
  - `membership_plan`, `rfid_cards`, etc. (existing fields, reused as-is)

- **Auth payloads**
  - Login request: `{ user_name?: string, email?: string, phone?: string, password: string }`
  - Login success: `{ token, user }` where `user` omits `password`.
  - Register request: `{ user_name, password, profile: { email, ... } }`

- **JWT payload**
  - `{ sub: user.user_id, role: "user" }`

- **Refresh token model**
  - Refresh token payload: `{ sub: user.user_id, role: "user", type: "refresh" }`
  - Stored server-side as:
    - `user_id: string`
    - `token_hash: string` (hash of the raw refresh token)
    - `expires_at: Date` (TTL-indexed for automatic cleanup)
    - `created_at: Date`
    - `revoked_at?: Date`
  - One or a small bounded number of active refresh tokens per user (e.g. per device/session).

## API Design
**How do components communicate?**

- **New endpoints (user auth)**
  - `POST /api/auth/register`
    - Request: `{ user_name, password, profile: { email, phone?, ... } }`
    - Response: `{ success: true, data: { user: SafeUser, accessToken, refreshToken } }`
  - `POST /api/auth/login`
    - Request: `{ user_name?: string, email?: string, phone?: string, password }`
    - Behavior: resolve the user by one of the identifiers (email, username, or phone) with a consistent, case-insensitive lookup.
    - Response: `{ success: true, data: { user: SafeUser, accessToken, refreshToken } }`
  - `POST /api/auth/refresh`
    - Purpose: exchange a valid refresh token for a new access token (and optionally rotate the refresh token).
    - Request: `{ refreshToken }`
    - Response: `{ success: true, data: { accessToken, refreshToken? } }`
    - Behavior: validate refresh token (hash match, not expired, not revoked), issue new short-lived access token, and optionally rotate refresh token (invalidate old, create new).

- **Existing endpoints reused by mobile (protected via `authenticate`)**
  - `GET /api/sessions` — user history (filtered by `req.user.id` for non-admins).
  - `GET /api/sessions/:session_id` — receipt details.
  - `GET /api/lots`, `GET /api/lots/:lot_id`, `GET /api/lots/:lot_id/zones` — lots and layout.
  - `GET /users/:uid`, `PUT /users/:uid` — profile and membership info.
  - `GET /api/memberships`, `GET /api/memberships/:id` — plans.

- **Authentication/authorization approach**
  - Both admin and user tokens (access and refresh) use the same `jwt_secret` and HS256, with a `type` claim to distinguish `access` vs `refresh`.
  - `authenticate` accepts valid **access** tokens and sets `req.user.role` based on payload.
  - Existing `requireAdmin` / `requireRole` continue to gate admin-only endpoints.

## Component Breakdown
**What are the major building blocks?**

- **Backend**
  - `AuthController` (new): user login/register logic.
  - `authRoutes` (new): mount at `/api/auth` (register/login).
  - `UserController` (existing): CRUD, membership and RFID operations.
  - `AdminController` (existing): admin login and management.
  - `middleware/auth.js` (existing): JWT verification and role-based guards.

- **Mobile app**
  - `AuthService` / `api/auth.ts`: wrappers for `/api/auth/login` and `/api/auth/register`.
  - `useAuth` hook / auth store: manage current user, token, and login/logout.
  - Navigation guards: routes that require an authenticated user.

## Design Decisions
**Why did we choose this approach?**

- Reuse existing JWT middleware and configuration to avoid duplicating auth logic.
- Encode user vs admin distinction purely in the JWT `role` claim, so role-based access control remains simple.
- Support multiple identifiers (email, username, phone) to align with mobile requirements while keeping backend lookups consolidated in a single resolver.
- Return a consistent `SafeUser` shape from both admin and user auth responses (without sensitive fields).

## Non-Functional Requirements
**How should the system perform?**

- **Performance**
  - Login/register endpoints should respond within typical backend latency (no heavy queries; single user lookup + bcrypt hash check).
  - JWT verification remains constant-time per request; reuse existing `authenticate`.
- **Security**
  - Passwords must be hashed with a strong algorithm (e.g. bcrypt with suitable cost).
  - **Access tokens** must be short-lived (e.g. ~15 minutes by default) and used only for API access.
  - **Refresh tokens** must be long-lived but revocable, stored hashed server-side, and scoped per user/device where possible.
  - Validate and sanitize input for auth endpoints to prevent injection and abuse.
  - Rate-limit login attempts (reuse or extend existing rate limiting strategy).
- **Reliability**
  - Auth endpoints should behave predictably with clear error messages for invalid credentials and validation errors.
  - Avoid leaking information that lets attackers enumerate valid usernames/emails.

