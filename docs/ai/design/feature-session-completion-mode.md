---
phase: design
title: System Design & Architecture
description: Define the technical architecture, components, and data models
---

# System Design & Architecture — Session Completion Mode

## Architecture Overview
**What is the high-level system structure?**

- Backend configuration env var **`SESSION_COMPLETION_MODE`** (final name) with allowed values:
  - `operator` — driver interacts with a human operator at exit; operator UI drives which completion endpoint is used.
  - `kiosk` — driver interacts with an exit kiosk; kiosk performs the full atomic exit using `exitFlow`.
  - Invalid or missing value → default `operator`; implementation should normalize (e.g. lowercase) before comparing.
- When the env var is missing or invalid, the backend uses a **safe default** of `operator` mode and logs a startup warning; changing the mode in V1 requires updating env + restart/redeploy (no runtime hot-swap).
- No new services are added; we reuse existing components described in `knowledge-session.md`:
  - `SessionRoutes` and `SessionController` for HTTP handling.
  - Existing session endpoints: `calculateExitBill`, `processPayment`, `completeSession`, `exitFlow`, `exitOverride`.
  - Frontend UIs (operator console, kiosk app) read a **config value** that ultimately comes from the env var and adjust which actions they expose.

```mermaid
graph TD
  Env[SESSION_COMPLETION_MODE<br/>(operator|kiosk)] --> BackendConfig[Backend config loader]
  BackendConfig --> SessionAPI[Session API<br/>/api/sessions]

  SessionAPI -->|completeSession / exitFlow / exitOverride| SessionController
  SessionController --> SessionService
  SessionController --> SessionModel[(Session)]

  BackendConfig --> FrontendConfig[Config endpoint / build-time inj.]
  FrontendConfig --> OperatorUI[Operator Console]
  FrontendConfig --> KioskUI[Kiosk App]

  OperatorUI -->|operator mode flows| SessionAPI
  KioskUI -->|kiosk atomic exitFlow| SessionAPI
```

- Key components and responsibilities
  - **Env/config layer**: parses `SESSION_COMPLETION_MODE`, validates it, and exposes a typed value to the rest of the backend.
  - **Session API & controller**: unchanged core semantics; may later add light helpers or logging tagged with the mode (out of scope for this documentation phase).
  - **Frontend clients**: use the configured mode to choose between:
    - Stepwise exit (`calculateExitBill` → `processPayment` → `completeSession`).
    - Atomic exit (`exitFlow`).
    - Admin override (`exitOverride`).

## Data Models
**What data do we need to manage?**

- Core entities remain unchanged (see `knowledge-session.md`):
  - `Session`: `status`, `bill`, `events`, `membership_covered_at_entry`, etc.
  - `Lot`, `User`, `GuestCard`, `GuestPayment`.
- New configuration concept:
  - **Session completion mode** (global, process-level).
    - Stored only as an **env var** and derived config value; **no new database fields** are introduced.
    - May be surfaced via an optional lightweight config endpoint so frontends can read it at runtime without rebuild.
- Data flow between components
  - On process start, backend reads `SESSION_COMPLETION_MODE`, validates (`operator`/`kiosk`), and keeps it in a config module.
  - When serving a config endpoint (if implemented), backend returns this value so clients can adapt behavior.
  - Session documents continue to flow through existing lifecycle states; the mode only affects **which endpoint is called**, not the stored data.

## API Design
**How do components communicate?**

- External APIs (session module — unchanged endpoints)
  - `POST /api/sessions/:session_id/calculate-bill`
  - `POST /api/sessions/:session_id/payment`
  - `POST /api/sessions/:session_id/complete`
  - `POST /api/sessions/:session_id/exit`
  - `POST /api/sessions/:session_id/exit-override` (admin only)
- Optional config endpoint (if implemented)
  - `GET /api/config`
    - Response (minimum shape): `{ session_completion_mode: "operator" | "kiosk" }`
    - Auth: protected by the same JWT-based `authenticate` middleware used for other APIs; kiosks and operator consoles call it with their normal credentials.
- Mode-driven usage patterns
  - **operator mode**
    - Operator UI is expected to:
      - Use `calculateExitBill` + `payment` + `complete` (stepwise) for most flows, **or**
      - Use `exitFlow` (atomic) for convenience when appropriate (e.g. fast lane).
      - Use `exitOverride` for disputes / lost cards (admin).
    - Recommended high-level flow (guest):
      - Scan card → `lookup-by-rfid` → `calculateExitBill` → `payment` → `completeSession` (or `exitFlow` for atomic).
    - Recommended high-level flow (member):
      - Scan card → `lookup-by-rfid` → `exitFlow` or `completeSession` (no payment required when membership covers it).
  - **kiosk mode**
    - Exit kiosk UI should:
      - Prefer **atomic exit** via `POST /api/sessions/:session_id/exit` (`exitFlow`), including payment or membership handling.
      - Use `exitOverride` only through admin or maintenance flows when necessary.
    - Recommended high-level flow (guest):
      - Driver scans card at exit kiosk → kiosk calls `lookup-by-rfid` → kiosk calls `exitFlow` to compute bill, handle payment, and complete session.
    - Recommended high-level flow (member):
      - Driver scans card at exit kiosk → kiosk calls `lookup-by-rfid` → kiosk calls `exitFlow` which completes with zero amount when membership applies.
- Authentication/authorization approach
  - Reuse existing `authenticate`, `requireAdmin`, and `requireRole(['admin','kiosk'])`.
  - The new mode **does not change RBAC**; it only affects recommended flow usage by clients.

## Component Breakdown
**What are the major building blocks?**

- Backend
  - Config module: reads and validates `SESSION_COMPLETION_MODE`; exposes it as a simple getter or constant.
  - Session module: unchanged functional handlers, but knowledge/docs updated to describe behavior per mode.
- Frontend / kiosk
  - Operator console: reads the mode and shows operator-centric termination actions in operator deployments.
  - Kiosk app: in kiosk mode, wires scan → lookup-by-rfid → exit (`exitFlow`) as the primary exit path.

## Design Decisions
**Why did we choose this approach?**

- Key architectural decisions and trade-offs
  - **Global env var over per-session flag**: session completion is a deployment-level concern (how the site is staffed and configured), not a per-session property.
  - **Reuse existing endpoints** instead of introducing new ones; keeps the session module smaller and easier to maintain.
  - **Backend-owned configuration**: even if frontends mostly consume this config, defining it in the backend `.env` keeps one source of truth.
- Alternatives considered
  - Per-kiosk configuration in the database (more flexible but requires new models and admin UI).
  - Inferring mode purely from kiosk type (`kiosk_type` field) without an explicit global mode; rejected because operations explicitly requested a clear env-level “who driver interacts with” flag.
- Patterns and principles applied
  - Configuration over code: behavior toggled by config, not forked code paths.
  - Backwards compatibility: existing clients can continue to use current flows while new deployments adopt the env var.

## Non-Functional Requirements
**How should the system perform?**

- Performance targets
  - Reading a single env var at startup is negligible; no runtime performance impact expected.
  - If a config endpoint is added, it should be lightweight and cacheable.
- Scalability considerations
  - Mode is process-level; horizontally scaled instances simply read the same env var.
- Security requirements
  - Do not expose sensitive env vars; only the **mode string** (`operator`/`kiosk`) is safe to surface to clients.
  - RBAC for exit endpoints remains as described in `knowledge-session.md` (admin-only override, session ownership checks).
- Reliability/availability needs
  - Provide a **safe default** when the env var is missing or invalid (default to `operator` and log a warning).
  - Misconfiguration should fail fast at startup or degrade gracefully with the documented default; runtime hot-swapping of the mode via DB/config service is explicitly **out of scope for V1** and can be considered in a future iteration if operational needs arise.

