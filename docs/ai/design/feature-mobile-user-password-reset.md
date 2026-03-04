---
phase: design
title: System Design & Architecture
description: Define the technical architecture, components, and data models
---

# System Design & Architecture — Mobile User Password Reset

## Architecture Overview
**What is the high-level system structure?**

```mermaid
graph TD
  MobileApp[Mobile App\n(React Native / Expo)] -->|Request reset, submit code+password| API[Backend API\n(Node.js + Express)]
  API --> AuthController[Auth / Password Reset Controller]
  AuthController --> UserModel[User Model\n(MongoDB)]
  AuthController --> ResetTokenStore[Password Reset Token Store\n(User fields or separate collection)]
  AuthController --> NotificationService[Notification Service\n(Email / SMS)]

  NotificationService --> EmailProvider[Email Provider]
  NotificationService --> SMSProvider[SMS Provider (optional)]
```

- The mobile app initiates and completes password reset using dedicated auth endpoints.
- The backend manages reset tokens/codes, validates them, updates the user's password, and coordinates notifications.
- Password reset integrates with existing JWT/refresh token logic to ensure old tokens are invalidated or become unusable.

## Data Models
**What data do we need to manage?**

- **User**
  - Reuse existing `User` model (fields like `_id`, `email`, `username`, `phone`, `password`, `role`).
  - Ensure `password` remains hashed using the same algorithm used by `mobile-user-auth`.
  - Optionally track metadata:
    - `lastPasswordResetAt: Date`
    - `passwordResetCount: number` (for monitoring/abuse detection)

- **Password Reset Token/Code**
  - Either as a dedicated collection `PasswordResetToken` or as embedded fields on `User`:
    - `userId: ObjectId`
    - `tokenHash: string` (hash of the raw token/code; never store plain token)
    - `channel: "email" | "sms"`
    - `expiresAt: Date`
    - `usedAt?: Date`
    - `createdAt: Date`
  - For a simple implementation, we can store a single `resetTokenHash` + `resetTokenExpiresAt` on the `User` document and enforce one active token per user.

## API Design
**How do components communicate?**

- **POST `/api/auth/request-password-reset`**
  - **Purpose:** Initiate password reset for a mobile user.
  - **Request body:**
    - `identifier: string` (email, username, or phone)
  - **Behavior:**
    - Look up the user by identifier in a case-insensitive, secure way.
    - If user exists:
      - Generate a random token or 6-digit code.
      - Hash and persist the token with `expiresAt` (e.g. 15–30 minutes).
      - Send the token/code via email (and SMS if available and in scope).
    - Always return a generic success response (e.g. `200 OK`, message: "If an account exists, you will receive instructions").
  - **Response:**
    - `200 OK` with generic message, regardless of whether the user exists.

- **POST `/api/auth/reset-password`**
  - **Purpose:** Complete password reset using token/code and a new password.
  - **Request body:**
    - `token: string` (reset token or code)
    - `newPassword: string`
  - **Behavior:**
    - Find matching reset token record by hashed token.
    - Validate token is not expired and not already used.
    - Update user's `password` (hashed) and set `lastPasswordResetAt`.
    - Mark the token as used (or clear/reset the token fields on the user).
    - Invalidate or mark for invalidation any outstanding refresh tokens/sessions.
  - **Response:**
    - `200 OK` on success.
    - `400/401` for invalid/expired/used tokens with generic messaging.

- **Authentication/Authorization**
  - Both endpoints are **public** (no existing JWT required).
  - Regular JWT auth middleware is not applied; instead, validation is via reset token.

## Component Breakdown
**What are the major building blocks?**

- **Backend**
  - `AuthController` / `PasswordResetController` with:
    - `requestPasswordReset(req, res)`
    - `resetPassword(req, res)`
  - Service layer:
    - `PasswordResetService` handling token generation, storage, validation, and side effects (invalidate tokens, logging).
  - Notification integration:
    - `NotificationService` abstraction that can send password reset emails (and SMS if enabled).

- **Mobile Frontend**
  - Screens:
    - `ForgotPasswordScreen` (input identifier, show confirmation).
    - `ResetPasswordScreen` (input token/code + new password).
  - Hooks:
    - `usePasswordReset()` for calling the two endpoints and handling loading/error states.
  - UI:
    - Follow existing design system for inputs, buttons, and error/success messaging.

## Design Decisions
**Why did we choose this approach?**

- **Code-based vs link-based reset**
  - Primary flow is **code-based reset** (e.g. 6-digit code) to keep the entire experience inside the mobile app and avoid requiring deep links or a separate web UI.
  - Emails/SMS contain a code and optional link to documentation/support; the code is sufficient to reset in-app.

- **Token storage**
  - Storing a hashed token rather than plain text reduces impact if the database is compromised.
  - A single active token per user simplifies logic and rate limiting.

- **Generic responses**
  - `request-password-reset` does not reveal whether a user exists, reducing account enumeration risk.

## Non-Functional Requirements
**How should the system perform?**

- **Performance**
  - Password reset endpoints are low-frequency; standard API latency targets (e.g. < 500 ms) are acceptable.
  - Notification dispatch may be asynchronous (e.g. queue-based) to avoid blocking API responses.

- **Security**
  - Tokens/codes must be:
    - Random enough to resist guessing (e.g. 32+ chars for tokens or rate-limited 6-digit codes).
    - Time-limited (e.g. 15–30 minutes).
    - Single-use.
  - Rate-limit `request-password-reset` per identifier and per IP to mitigate abuse/brute force.
  - Enforce password complexity and reuse policies as defined in requirements/security docs.

- **Reliability**
  - Log all password reset requests and completions with non-sensitive metadata for audit.
  - Handle email/SMS delivery failures gracefully and expose minimal information to the client.

