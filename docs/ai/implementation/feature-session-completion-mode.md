---
phase: implementation
title: Implementation Guide
description: Technical implementation notes, patterns, and code guidelines
---

# Implementation Guide — Session Completion Mode

## Development Setup
**How do we get started?**

- Ensure backend dependencies are installed (`npm ci` or project-standard command in `backend/`).
- Configure `.env` based on `backend/.env.example`, including the new session completion mode env var once implemented.
- First admin: Run `node scripts/seedAdmin.js` from `backend/` to create a test admin (see root README and `knowledge-backend.md`).

## Code Structure
**How is the code organized?**

- Session-related code remains centered around:
  - `backend/routes/SessionRoutes.js`
  - `backend/controllers/SessionController.js`
  - `backend/services/SessionService.js`
  - `backend/models/Session.js` and related models (`User`, `Lot`, `GuestCard`, `GuestPayment`)
- The session completion mode will be represented as:
  - A **config module** that reads/validates the env var at startup.
  - Optional exposure via a config endpoint for frontends.

## Implementation Notes
**Key technical details to remember:**

### Core Features
- Feature: Session completion mode (operator vs kiosk)
  - Read `SESSION_COMPLETION_MODE` (or final chosen name) from env.
  - Validate against allowed values (`operator`, `kiosk`); default safely (likely `operator`) if missing/invalid.
  - Keep session lifecycle code in `SessionController` unchanged; the mode informs **which endpoints clients call**, not the internal logic.

### Patterns & Best Practices
- Centralize configuration:
  - Use a single config module to avoid scattering `process.env` reads throughout the code.
- Preserve existing behavior:
  - Do not change `completeSession`, `exitFlow`, or `exitOverride` semantics; only document and consume them differently per mode.

## Frontend integration (operator and kiosk UIs)

When building or configuring the **operator console** or **exit kiosk** client, use the backend mode so completion flows match the deployment.

### Reading the mode

- Call **GET /api/config** with the same JWT used for session APIs (admin, kiosk, or user token as appropriate).
- Response: `{ session_completion_mode: "operator" | "kiosk" }`.
- Cache the value for the session or a short TTL; refetch after login or when the app comes to foreground if you need to reflect env changes after a backend restart.

### Operator UI (Task 2.3)

When `session_completion_mode === "operator"`:

- **Completion flows** — Operator explicitly chooses when to complete:
  - **Stepwise (typical):** After lookup-by-rfid → **POST .../calculate-bill** → **POST .../payment** → **POST .../complete**.
  - **Atomic (convenience):** **POST .../exit** with `payment_method` and optional `payment_data` / `idempotency_key` to do bill + payment + complete in one call.
- **Override** — Surface **POST .../exit-override** (admin only) for lost card, dispute, or manual release. Send `reason`, optional `admin_id`, `amount_paid` in body.
- Do not auto-complete on payment; the operator must trigger complete or exit.

### Kiosk UI (Task 2.4)

When `session_completion_mode === "kiosk"`:

- **Primary exit path** — Use **POST .../exit** (exitFlow) as the main way to finish a session:
  - After driver scans card at exit, call **GET .../lookup-by-rfid** to get the session, then **POST .../exit** with `payment_method` (e.g. `cash`) and `payment_data` (e.g. `cash_drawer_confirmed`) for guests; for members, exitFlow will apply membership and complete with no payment.
- **Override** — Use **POST .../exit-override** only from an admin or maintenance flow (e.g. staff key), not as the default driver flow.
- Prefer a single “Complete exit” action that maps to **POST .../exit** rather than separate calculate → payment → complete steps.

### Summary

| Mode     | Who at exit | Primary completion API(s)                    | Override        |
|----------|-------------|----------------------------------------------|-----------------|
| operator | Operator    | complete (stepwise) or exit (atomic)         | exit-override   |
| kiosk    | Kiosk       | exit (atomic)                                | exit-override   |

## Integration Points
**How do pieces connect?**

- API integration details
  - Operator/kiosk UIs call **GET /api/config** for `session_completion_mode`, then use the endpoints above. Session APIs are unchanged.
- Database connections
  - No schema changes are required for this feature.
- Third-party service setup
  - None specific to this feature; payment gateways and hardware integrations remain out of scope.

## Error Handling
**How do we handle failures?**

- If the env var is invalid or missing:
  - Prefer failing fast at startup with a clear log, or
  - Default to a safe mode (e.g. `operator`) and log a warning.
- Any new config endpoint should:
  - Return a simple JSON shape (e.g. `{ session_completion_mode: "operator" }`) and standard error codes if unavailable.

## Performance Considerations
**How do we keep it fast?**

- Avoid per-request parsing of env vars; parse once at startup.
- If a config endpoint is added, keep it lightweight and cacheable.

## Security Notes
**What security measures are in place?**

- Authentication/authorization
  - Session endpoints (`completeSession`, `exitFlow`, `exitOverride`) continue to rely on existing auth + RBAC.
- Input validation
  - Keep existing body/param validation for session endpoints; any new config endpoint should validate inputs (if any) and sanitize output.
- Secrets management
  - The completion mode env var is not sensitive by itself, but should still be managed via standard env/secret mechanisms.

