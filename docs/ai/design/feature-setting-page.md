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
    User[Authenticated User] --> SettingsRoute[/settings Route]
    Admin[Admin User] --> SettingsRoute
    SettingsRoute --> SettingsPage[Settings Page UI]
    SettingsPage --> PersonalSettingsService[Personal Settings Service]
    SettingsPage --> RuntimeConfigService[Runtime Config Service]
    PersonalSettingsService -->|GET/PUT /api/settings/me| PersonalSettingsAPI[Personal Settings API]
    RuntimeConfigService -->|GET/PATCH /api/config| RuntimeConfigAPI[Runtime Config API]
    PersonalSettingsAPI --> Auth[JWT Auth Middleware]
    RuntimeConfigAPI --> Auth
    RuntimeConfigAPI --> AdminGuard[Require Admin]
    PersonalSettingsAPI --> PersonalStore[(User Settings Store)]
    RuntimeConfigAPI --> ConfigSchema[Config Schema + Validation]
    RuntimeConfigAPI --> RuntimeStore[(Runtime Config Store)]
  ```
- Key components and their responsibilities
  - Settings page container: orchestrates two scopes on one page (personal + system).
  - Personal settings section: renders and submits current-user settings (v1: theme).
  - System config section: renders and submits admin runtime config keys with effect metadata.
  - Frontend service layer: separates personal endpoint calls from runtime config endpoint calls.
  - Backend auth middleware: enforces authentication for both scopes and admin role for system config.
- Technology stack choices and rationale
  - Reuse existing React + router architecture with `SETTINGS_ROUTE`.
  - Keep backend within current Express middleware and JWT conventions.
  - Use existing design tokens and Phosphor icons for consistency.

## Data Models
**What data do we need to manage?**

- Core entities and their relationships
  - `UserSettings` is associated to one user account (`userId` owner).
  - `RuntimeConfig` is global/system-level and role-protected (admin write access).
- Data schemas/structures
  - Personal settings view model (v1):
    - `{ theme: "light" | "dark" | "system" }`
  - Runtime config view model (v1 editable keys only):
    - `{ rate_per_hour, max_membership_covered_hours, bill_prefer_fixed_when_both, anpr_confidence_threshold, session_completion_mode, pagination_max_limit, session_stuck_threshold_hours, gate_open_duration_ms, membership_payment_method }`
  - Runtime config response also carries effect metadata from backend config schema:
    - `{ ..., effects: Record<string, "immediate" | "restart_required" | "auth_reconfirm_required"> }`
- Data flow between components
  - On mount:
    - fetch personal settings for authenticated user.
    - fetch runtime config if current user is admin.
  - On save:
    - personal: validate and submit user settings payload.
    - system: validate and submit admin config payload.
  - On success: merge server response and clear dirty state for the affected scope only.

## API Design
**How do components communicate?**

- External APIs (if applicable)
  - None.
- Internal interfaces
  - Frontend service functions:
    - `getMySettings(): Promise<UserSettings>`
    - `updateMySettings(input: Partial<UserSettings>): Promise<UserSettings>`
    - `getRuntimeConfig(): Promise<RuntimeConfigResponse>`
    - `patchRuntimeConfig(input: Partial<RuntimeConfigEditable>): Promise<RuntimeConfigPatchResponse>`
  - Backend routes:
    - `GET /api/settings/me` (authenticated user only; v1 returns `theme`)
    - `PUT /api/settings/me` (authenticated user only; v1 accepts `theme`)
    - `GET /api/config` (authenticated admin only)
    - `PATCH /api/config` (authenticated admin only)
- Request/response formats
  - Personal settings:
    - Request: `{ theme }`
    - Response: `{ success: true, data: { theme } }`
  - Runtime config:
    - GET response includes masked sensitive keys and `effects` map.
    - PATCH request includes editable whitelist keys only.
    - PATCH response includes `success` and optional `requires_restart` / `requires_auth_reconfirm`.
- Authentication/authorization approach
  - Use existing `authenticate` middleware from `backend/middleware/auth.js`.
  - Apply admin role guard for runtime config APIs; non-admin users can access only personal settings scope.

## Component Breakdown
**What are the major building blocks?**

- Frontend components (if applicable)
  - `SettingsPage` container
  - `PersonalSettingsSection` (theme)
  - `SystemConfigSection` (admin-only runtime config)
  - Tab bar inside `SettingsPage` for admin scope switching:
    - `Personal` tab
    - `System (Admin)` tab
  - UI micro-behavior for runtime keys:
    - effect hints (`(immediate)` / restart required cues) are shown only when the user focuses/clicks a specific field (not globally)
  - `SettingsActions` (save/reset per scope or scoped action group)
  - Optional reusable hooks: `useSettingsQuery`, `useSettingsFormState`
- Backend services/modules
  - Personal settings route/controller module (`/api/settings/me`)
  - Existing config route/controller module (`/api/config`) and config schema validation
  - Personal settings persistence service/repository
- Database/storage layer
  - User settings table/document keyed by `userId` (personal scope)
  - Existing config store/schema for runtime config (system scope)
- Third-party integrations
  - None required for v1.

## Design Decisions
**Why did we choose this approach?**

- Key architectural decisions and trade-offs
  - Keep a dedicated `/settings` page with dual scopes to avoid fragmented user/admin configuration experiences.
  - Reuse existing admin runtime config API instead of creating a parallel system-config endpoint.
  - Start with explicit save action for predictable UX and easier rollback on failure.
  - Desktop-oriented UI layout: use available horizontal space (wide container + reduced stacking) and keep the header minimal.
- Alternatives considered
  - Auto-save on each field change (faster but riskier for accidental changes and higher API churn).
  - Splitting personal and system config into separate routes (simpler permissions model but weaker discoverability).
- Patterns and principles applied
  - Single source of truth for route (`SETTINGS_ROUTE`).
  - Clear separation: presentation components, state hook, API adapter, and per-scope services.

## Non-Functional Requirements
**How should the system perform?**

- Performance targets
  - Settings data fetch and paint target p95 < 1.5s in staging-like baselines.
- Scalability considerations
  - Data model and UI sections should support adding personal keys and runtime keys without route redesign.
- Security requirements
  - Enforce JWT auth for all settings endpoints.
  - Enforce admin-only access for runtime config mutation.
  - Validate and whitelist input keys to prevent unauthorized setting mutation.
- Reliability/availability needs
  - Gracefully handle load/save errors with retry affordance and non-destructive UI state.
  - If runtime config cannot be loaded for admin users, preserve personal settings functionality.

