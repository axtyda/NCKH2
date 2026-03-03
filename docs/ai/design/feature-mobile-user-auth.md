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
  - `user_name` (string, unique)
  - `profile` (object, contains at least `email`, name, phone)
  - `password` (string, **hashed**; ensure pre-save hook hashes on change)
  - `membership_plan`, `rfid_cards`, etc. (existing fields, reused as-is)

- **Auth payloads**
  - Login request: `{ user_name?: string, email?: string, password: string }`
  - Login success: `{ token, user }` where `user` omits `password`.
  - Register request: `{ user_name, password, profile: { email, ... } }`

- **JWT payload**
  - `{ sub: user.user_id, role: "user" }`

## API Design
**How do components communicate?**

- **New endpoints (user auth)**
  - `POST /api/auth/register`
    - Request: `{ user_name, password, profile: { email, ... } }`
    - Response: `{ success: true, data: { user: SafeUser, token } }`
  - `POST /api/auth/login`
    - Request: `{ user_name?: string, email?: string, password }`
    - Response: `{ success: true, data: { user: SafeUser, token } }`

- **Existing endpoints reused by mobile (protected via `authenticate`)**
  - `GET /api/sessions` — user history (filtered by `req.user.id` for non-admins).
  - `GET /api/sessions/:session_id` — receipt details.
  - `GET /api/lots`, `GET /api/lots/:lot_id`, `GET /api/lots/:lot_id/zones` — lots and layout.
  - `GET /users/:uid`, `PUT /users/:uid` — profile and membership info.
  - `GET /api/memberships`, `GET /api/memberships/:id` — plans.

- **Authentication/authorization approach**
  - Both admin and user tokens use the same `jwt_secret` and HS256.
  - `authenticate` accepts any valid token and sets `req.user.role` based on payload.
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
- Keep the initial scope limited to username/email + password to avoid complexity from OAuth or third-party identity providers.
- Return a consistent `SafeUser` shape from both admin and user auth responses (without sensitive fields).

## Non-Functional Requirements
**How should the system perform?**

- **Performance**
  - Login/register endpoints should respond within typical backend latency (no heavy queries; single user lookup + bcrypt hash check).
  - JWT verification remains constant-time per request; reuse existing `authenticate`.
- **Security**
  - Passwords must be hashed with a strong algorithm (e.g. bcrypt with suitable cost).
  - Tokens must expire (e.g. 1h by default); support refresh tokens in future if needed.
  - Validate and sanitize input for auth endpoints to prevent injection and abuse.
  - Rate-limit login attempts (reuse or extend existing rate limiting strategy).
- **Reliability**
  - Auth endpoints should behave predictably with clear error messages for invalid credentials and validation errors.
  - Avoid leaking information that lets attackers enumerate valid usernames/emails.

