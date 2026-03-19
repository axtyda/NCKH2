---
phase: requirements
title: Requirements & Problem Understanding
description: Clarify the problem space, gather requirements, and define success criteria
---

# Requirements & Problem Understanding

## Problem Statement
**What problem are we solving?**

- The system lacks one unified Settings page for both configuration scopes: current-user preferences (for example theme) and system runtime config.
- Authenticated users need a predictable place to manage their own settings, while admins need a safe interface for runtime config management.
- Current workaround is split and inconsistent (manual API usage for system config and implicit defaults for user preferences), which increases friction and confusion.

## Goals & Objectives
**What do we want to achieve?**

- Primary goals
  - Deliver a functional Settings page at `/settings` with two scopes:
    - Current-user config (v1 includes theme preference).
    - System runtime config (admin only).
  - Support explicit-save config management with immediate feedback on load/validation/save outcomes.
  - Keep behavior aligned with existing auth/role middleware and frontend design system.
- Secondary goals
  - Provide a clear structure that supports incremental expansion of settings sections.
  - Ensure accessibility and responsive behavior from first release.
- Non-goals (what's explicitly out of scope)
  - Rebuilding the authentication system or role model.
  - Introducing unrelated profile-management workflows (avatar uploads, advanced account lifecycle).
  - Large information architecture redesign outside the Settings page scope.

## User Stories & Use Cases
**How will users interact with the solution?**

- As an authenticated user, I want to open `/settings` and view my current preferences so that I understand my current configuration.
- As an authenticated user, I want to update my theme preference so that my UI experience matches my preference.
- As an admin user, I want to open `/settings` and view effective runtime config so that I understand current system behavior.
- As an admin user, I want to update selected non-sensitive config keys and save changes so that operational behavior can be adjusted safely.
- As an admin user, I want validation and error messages when input is invalid or save fails so that I can fix issues quickly.
- Key workflows and scenarios
  - User opens Settings page and edits personal preference (theme) then clicks explicit `Save changes`.
  - Admin opens Settings page and sees grouped system config sections with effect metadata.
  - Admin changes one or more allowed fields and clicks explicit `Save changes`.
  - Admin receives response cues when changes require restart or auth re-confirm.
  - User/admin leaves without saving and unsaved changes are not persisted.
- Edge cases to consider
  - Session expires while user is on Settings page.
  - Non-admin user attempts access and is blocked by existing guards.
  - Slow/failing network while loading or saving settings.

## Success Criteria
**How will we know when we're done?**

- Measurable outcomes
  - `/settings` renders for authenticated users without runtime errors.
  - At least one end-to-end preference update flow completes successfully.
  - Save and error states are visible and understandable to users.
- Acceptance criteria
  - Settings page is reachable via `SETTINGS_ROUTE` (`/settings`).
  - Settings data is loaded and mapped per scope:
    - Personal settings from user-scoped endpoint (v1 includes `theme`).
    - System settings from existing backend config API.
  - Save action uses explicit submit (`Save changes`) for both scopes.
  - Unauthorized access is handled by existing auth/guard flow; non-admin users cannot edit system runtime config.
  - UI uses project design system (Phosphor icons, tokens, spacing, typography).
  - V1 personal editable field list:
    - `theme` (`light` | `dark` | `system`)
  - V1 editable field list is limited to non-sensitive, operations-focused keys already in backend schema:
    - `rate_per_hour`
    - `max_membership_covered_hours`
    - `bill_prefer_fixed_when_both`
    - `anpr_confidence_threshold`
    - `session_completion_mode`
    - `pagination_max_limit`
    - `session_stuck_threshold_hours`
    - `gate_open_duration_ms`
    - `membership_payment_method`
- Performance benchmarks (if applicable)
  - Initial settings fetch target: < 1.5s p95 measured from browser request start to first usable render in staging.
  - Save interaction target: visual acknowledgment within 300ms after API response is received.

## Constraints & Assumptions
**What limitations do we need to work within?**

- Technical constraints
  - Existing routing uses `SETTINGS_ROUTE` constant and JWT-based auth middleware in backend.
  - Must follow frontend design system and existing component conventions.
- Business constraints
  - Feature should be low-risk, backward-compatible, and deliver incremental value quickly.
- Time/budget constraints
  - First iteration should focus on essential settings only, then extend by follow-up tasks.
- Assumptions we're making
  - Backend config API (`GET/PATCH /api/config`) remains admin-only and stable.
  - A user-scoped settings endpoint exists or will be added for persisting `theme`.
  - Sensitive/auth-critical keys stay masked/not editable in v1 UI.

## Questions & Open Items
**What do we still need to clarify?**

- Do we need audit metadata (updatedAt/by) surfaced in UI?
- Should v1 show restart/auth-reconfirm keys as read-only with explanatory badges, or hide them entirely?
- Should personal and system config appear as separate sections or separate tabs in `/settings`? Decision (implemented): admins get two tabs in `/settings`: `Personal` and `System (Admin)`. Non-admins only see `Personal`.

