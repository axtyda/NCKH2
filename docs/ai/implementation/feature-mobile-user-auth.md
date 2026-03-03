---
phase: implementation
title: Implementation Guide
description: Technical implementation notes, patterns, and code guidelines
---

# Implementation Guide — Mobile User Auth

## Development Setup
**How do we get started?**

- Ensure backend `.env` contains a valid `JWT_SECRET` via config service (`jwt_secret`).
- Run backend in development mode and verify existing admin login still works (`POST /api/admins/login`).
- Prepare at least one test `User` document with `user_id`, `user_name`, `profile.email`, and `password` (hashed through model pre-save).
- For the mobile app, configure the API base URL and ensure HTTPS is available in non-local environments.

## Code Structure
**How is the code organized?**

- Backend:
  - New `AuthController` file under `backend/controllers/AuthController.js` (or similar naming).
  - New `authRoutes` under `backend/routes/authRoutes.js`, mounted as `/api/auth` in `backend/server.js`.
  - Reuse `middleware/auth.js` for token validation and roles.
- Mobile:
  - Auth API wrapper in `src/api/auth.ts` or `src/api/auth.js`.
  - Auth state management via a hook (`src/hooks/useAuth.ts`) or store (`src/store/authStore.ts`).
  - Login/Register screens in `src/screens/auth/`.

## Implementation Notes
**Key technical details to remember:**

- **JWT issuance for users**
  - Token payload: `{ sub: user.user_id, role: "user" }`.
  - Use the same secret and algorithm as admin tokens (`HS256`).
  - Keep token lifetime reasonable (e.g. `1h`) and document for mobile client.

- **Password handling**
  - Ensure the `User` model hashes `password` via a pre-save hook (similar to `Admin.comparePassword` behavior).
  - Implement `user.comparePassword` instance method for login verification.
  - Never return `password` in any API response; strip it from `user.toObject()`.

- **Responses**
  - Standardize user auth responses:
    - On success: `{ success: true, message: "Login successful", data: { user: SafeUser, token } }`.
    - On failure: `{ success: false, message: "Invalid credentials" }` with status `401`.

- **Mobile integration**
  - Store tokens in secure storage (`AsyncStorage`, `SecureStore`, etc. depending on stack).
  - Attach `Authorization: Bearer <token>` to all protected API calls.
  - Implement automatic logout on 401/expired token where appropriate.

## Integration Points
**How do pieces connect?**

- Admin tokens and user tokens are both validated by `authenticate` and distinguished by `req.user.role`.
- Existing routes that are currently admin-only should remain that way via `requireAdmin` / `requireRole`.
- New mobile-only flows (history, membership, settings) will rely on `role: "user"` JWTs to access `/api/sessions`, `/users/:uid`, `/api/memberships`, etc.

## Error Handling
**How do we handle failures?**

- Return 400 for malformed requests (missing password, invalid body).
- Return 401 for invalid credentials or expired token.
- Avoid leaking whether a given email/username exists; use generic error messages where feasible.
- Log authentication failures server-side with minimal sensitive data.

## Performance Considerations
**How do we keep it fast?**

- Use indexed fields for user lookup (e.g. `user_name`, `profile.email`).
- Avoid heavy joins/aggregations in auth endpoints; keep them to a single user query and hash comparison.

## Security Notes
**What security measures are in place?**

- Strong password hashing and validation.
- JWTs signed with a secret managed via config service; no hard-coded secrets.
- Role-based access control enforcing separation between admins, kiosks, and app users.
- Optional login rate limiting to mitigate brute-force attacks.

