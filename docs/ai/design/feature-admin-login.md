---
phase: design
title: System Design & Architecture
description: Define the technical architecture, components, and data models
---

# System Design & Architecture

## Architecture Overview
**What is the high-level system structure?**

- Include a mermaid diagram that captures the main components and their relationships. Example:
  ```mermaid
  graph TD
    AdminUser[Admin User] -->|Submit credentials| LoginUI[Management App Login Page]
    LoginUI -->|POST /api/admins/login| AuthAPI[Backend Auth API]
    AuthAPI -->|Validate credentials + role| UserStore[(User/Auth Store)]
    AuthAPI -->|token + role=admin| LoginUI
    LoginUI --> SessionStore[Client Session State + Storage]
    SessionStore --> RouteGuard[Admin Route Guard]
    RouteGuard -->|authorized| SettingPage[Setting Page]
    RouteGuard -->|unauthorized| LoginUI
  ```
- Key components and their responsibilities
  - Login UI collects admin credentials and initiates auth request.
  - Auth API validates credentials and enforces admin-role eligibility.
  - Session state stores auth token/user role and exposes auth status.
  - Route guard validates authenticated + admin role before protected route render.
  - Setting page continues to work on top of authorized session context.
- Technology stack choices and rationale
  - Reuse current desktop frontend management stack and existing backend auth endpoint pattern to minimize risk and delivery time.

## Data Models
**What data do we need to manage?**

- Core entities and their relationships
  - `AdminAuthRequest`: `{ user_name?, email?, password }` (at least one of `user_name` or `email` is required).
  - `AdminAuthResponse`: `{ success, message, data: { _id, admin_id, user_name, profile, token, ... } }`
  - `AuthSessionState`: `{ isAuthenticated, role, token, expiresAt, persistedAt }`
- Data schemas/structures
  - Role claim must include `admin` value checked at both API response handling and route-guard levels.
  - Login error shape should support safe debugging (message code) without sensitive details.
- Data flow between components
  - Login submit -> API response -> normalize session state -> guard checks -> route access decision.

## API Design
**How do components communicate?**

- External APIs (if applicable)
  - `POST /api/admins/login`.
- Internal interfaces
  - `loginAdmin(credentials): Promise<AuthSessionState>`
  - `isAdminAuthorized(session): boolean`
  - `requireAdminAccess(route): GuardDecision`
- Request/response formats
  - Request body includes credentials only.
  - Success response must provide `success`, `message`, and `data` object with `data.token`.
  - Error response provides generic failure code/message for UI + debug logs.
- Authentication/authorization approach
  - Authenticate using token-based session.
  - Desktop management frontend is admin-only; customer/non-admin login entry points are not implemented.
  - Authorize via explicit `admin` role check before protected screens.
  - Deny by default if role missing/invalid/session expired.
- Current implementation note: backend issues short-lived access JWT (default `~1h`), while the target ~30 day admin session is achieved via refresh-token rotation (`POST /api/admins/refresh`) with `admin_refresh_token_ttl_days`.

## Component Breakdown
**What are the major building blocks?**

- Frontend components (if applicable)
  - Admin login screen/form in `frontend`.
  - Frontend auth state/store and route guard utility.
  - Settings page integration points (consume auth state, preserve behavior).
- Backend services/modules
  - Admin credential validation handler.
  - Role verification logic for admin access.
- Database/storage layer
  - Existing user/auth tables or provider (no schema change assumed for MVP).
- Third-party integrations
  - Existing auth/token library or platform services only.

## Design Decisions
**Why did we choose this approach?**

- Key architectural decisions and trade-offs
  - Reuse existing auth pipeline, adding explicit admin-role constraints to reduce implementation risk.
  - Keep customer mobile-app authentication untouched; changes are isolated to desktop `frontend` + backend admin auth/session logic.
  - Route-level guard plus login-time role check provides defense-in-depth.
  - Console logs are added for debug visibility, kept focused/sanitized, and disabled in production.
- Alternatives considered
  - Single global middleware check only (rejected: less explicit for local route behavior and harder to debug).
  - Fully server-driven page gating without client guard (rejected for slower UI feedback in current app architecture).
- Patterns and principles applied
  - Principle of least privilege.
  - Fail-safe defaults (deny by default).
  - Separation of concerns (auth service vs UI vs route guard).

## Non-Functional Requirements
**How should the system perform?**

- Performance targets
  - Minimal additional render latency for guard checks; cache auth state in memory and persist session in storage.
- Scalability considerations
  - Guard and role checks should be reusable for future admin-only pages.
- Security requirements
  - Never log raw passwords or full token values.
  - Enforce role validation on both backend and client gating layer.
  - Handle session expiry and forced re-login on invalid token.
- Reliability/availability needs
  - Graceful error handling for network and auth failures with clear user feedback.
  - Persisted admin session should keep users logged in for up to 30 days before re-authentication.

## Known Gap To Resolve In Execution
**What is intentionally deferred to implementation phase?**

- Backend issues short-lived admin access JWT (configurable; default `~1h`).
- Long-lived (~30 day) admin persistence is implemented via refresh-token rotation:
  - `POST /api/admins/refresh` validates a stored hashed refresh token and rotates it.
  - Backend refresh tokens are stored with `admin_refresh_token_ttl_days` (default `30`).
  - Frontend retries the original request after refreshing access token on `401`, avoiding re-login until refresh expiry.

