---
phase: requirements
title: Requirements & Problem Understanding
description: Clarify the problem space, gather requirements, and define success criteria
---

# Requirements & Problem Understanding — Session Completion Mode

## Problem Statement
**What problem are we solving?**

- Today, the session exit/completion behavior is implicitly tied to how the UI is built (operator vs kiosk) and not centrally configurable.
- Operations want to decide **who the driver interacts with at exit** — an **operator** or a **kiosk** — and have the backend/frontends behave consistently with that decision.
- Without an environment-level switch, deployments risk **mixed or incorrect flows**, e.g. kiosks auto-completing sessions in an operator-driven site, or operators being forced to manually complete sessions where kiosks should be fully atomic.
- Currently, each deployment effectively “chooses” operator vs kiosk behavior by how each client is coded and configured, without a single backend-owned flag; this makes it harder to audit and reason about which flows are active in a given environment.

## Goals & Objectives
**What do we want to achieve?**

- Primary goals
  - Introduce a single **environment variable** that encodes **who the driver interacts with at exit**: `operator` or `kiosk`.
  - Ensure session completion flows (use of `completeSession`, `exitFlow`, `exitOverride`) are **driven by this env var**, not hard-coded in clients.
  - Keep the underlying session lifecycle (bill → payment → complete) **unchanged and backward compatible**.
- Secondary goals
  - Make it easy to document and reason about operator vs kiosk deployments in `knowledge-session*` docs.
  - Provide a clear path for frontends to read and apply the mode (e.g. kiosk UI vs operator console).
- Non-goals (what's explicitly out of scope)
  - Introducing new session states or changing existing `status` values beyond configuration-driven choice of flow.
  - Adding new HTTP endpoints; we will reuse `calculateExitBill`, `processPayment`, `completeSession`, `exitFlow`, and `exitOverride`.
  - Implementing new payment gateways or hardware integrations.

## User Stories & Use Cases
**How will users interact with the solution?**

- As an **operations manager**, I want to configure via an **env var** whether exits are handled by an **operator** or a **kiosk**, so deployments can match the physical layout and staffing model.
- As an **operator** in *operator mode*, I want my UI to present explicit **"Complete" / "Override" / "Atomic exit"** actions that call `completeSession`, `exitFlow`, or `exitOverride` appropriately, so I stay in control of when sessions are completed.
- As a **driver** in a *kiosk-only* deployment, I want the **exit kiosk** to perform the **full atomic exit flow** (bill, payment, complete) without needing an operator, so the experience is self-service.
- As a **developer**, I want a single, well-documented configuration that tells me which **completion URLs and flows** my frontend should wire up, so I don’t need ad-hoc flags per deployment.
- Key workflows and scenarios
  - Operator-led sites: driver talks to operator at both entry and exit; operator UI uses stepwise or atomic flows based on `SESSION_COMPLETION_MODE=operator`.
  - Kiosk-led sites: driver interacts mainly with kiosks; exit kiosk calls `exitFlow` end-to-end when `SESSION_COMPLETION_MODE=kiosk`.
  - Admin override remains available in both modes via `exitOverride` (admin only).
- Edge cases to consider
  - Deployments that mix kiosk and operator exits (e.g. daytime operator, nighttime kiosk).
  - Changing the env var between deployments and ensuring clients don’t cache stale behavior.

## Success Criteria
**How will we know when we're done?**

- The env var **`SESSION_COMPLETION_MODE`** is defined, documented in `.env.example`, and read by the backend. Allowed values: `operator` | `kiosk` (implementation may normalize case; invalid or missing → default `operator`).
- The env var has a clearly documented **default behavior**: when missing or invalid, the system treats the mode as `operator` (operator-led completion) and logs a warning during startup.
- Documentation (requirements, design, implementation knowledge for sessions) clearly describes:
  - The two modes (`operator`, `kiosk`).
  - Which endpoints are used in each mode to complete sessions.
- For a deployment configured as **operator**:
  - Operator-facing flows only complete sessions via explicit calls to `completeSession`, `exitFlow`, or `exitOverride`.
  - No kiosk-only auto-complete behavior is triggered unless explicitly wired via operator UI.
- For a deployment configured as **kiosk**:
  - Kiosk flows consistently use the existing **atomic exit** (`exitFlow`) to calculate bill, process payment (or membership), and complete the session.
- No changes are required to the **Session model** schema or core lifecycle to support this configuration.
- Measurable/acceptance outcomes:
  - Changing from operator-led to kiosk-led behavior (or vice versa) in an environment requires **only** updating the env var and redeploying/restarting the backend; no code changes or database migrations are needed.
  - In staging, both modes can be verified by changing the env var and restarting once per mode, with session flows behaving as documented in each case.

## Constraints & Assumptions
**What limitations do we need to work within?**

- Technical constraints
  - The env var is **static per deployment** (read at process start); changing it requires a restart/redeploy.
  - Existing endpoints (`completeSession`, `exitFlow`, `exitOverride`) must remain **backward compatible** for existing clients.
  - Session lifecycle and lot capacity logic (increment/decrement) must not be altered semantically.
- Business constraints
  - Some sites may continue to run **mixed operator + kiosk setups**; the first version will treat the env var as a **global default**, not a per-kiosk override.
  - Avoid introducing configuration that is hard to reason about for non-technical operations staff.
- Time/budget constraints
  - Focus on **configuration and documentation first**; implementation changes should be small and localized in a later `/execute-plan` phase.
- Assumptions we're making
  - The two modes `operator` and `kiosk` are sufficient to capture the main deployment patterns.
  - Frontend clients can access either the env var directly (server-rendered) or via a small config endpoint if needed.

## Questions & Open Items
**What do we still need to clarify?**

- **Resolved:** Env var name is **`SESSION_COMPLETION_MODE`**; allowed values **`operator`** | **`kiosk`**.
- Scope: is the env var **global** for the whole installation, or should we support per-lot or per-kiosk overrides in the future?
- Behavior for mixed setups:
  - How should we document/handle sites that truly mix operator and kiosk exits at the same time?
  - Do we need an intermediate “hybrid” mode, or is documentation + per-client behavior enough?
- Discovery: should we expose the configured mode via a **small config endpoint** (e.g. `/api/config`) so SPAs/kiosks don’t rely on build-time injection only?
- Testing: what end-to-end scenarios (smoke tests) do we want to define to prove both modes behave as expected?

