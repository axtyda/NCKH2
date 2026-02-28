---

## phase: planning
title: Project Planning & Task Breakdown
description: Break down work into actionable tasks and estimate timeline

# Project Planning & Task Breakdown — Session Completion Mode

## Milestones

**What are the major checkpoints?**

- Milestone 1: Requirements and design approved for session completion mode
- Milestone 2: Backend config + documentation changes implemented (env var, knowledge docs, .env.example)
- Milestone 3: Frontend/operator/kiosk flows updated to respect the mode, with tests and manual verification

---

## Implementation progress (reconciled)

**Current state:** Session completion mode is implemented end-to-end: backend (env, config module, GET /api/config), knowledge and implementation docs, automated tests (3.1), and frontend integration guidance for operator (2.3) and kiosk (2.4). Remaining: E2E/manual scripts (3.2) and deployment guidance (3.3).

### Status by task


| Task                                                        | Status          | Notes                                                                                                                           |
| ----------------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| 1.1 Finalize env var name and update docs                   | **Done**        | `SESSION_COMPLETION_MODE`, allowed `operator` | `kiosk`; requirements + design updated                                          |
| 1.2 Add env var to `.env.example` / `.env`                  | **Done**        | Added to `backend/.env.example` with comments                                                                                   |
| 1.3 Update knowledge-session.md (modes, endpoints)          | **Done**        | New "Session completion mode" section; env list and Next Steps updated                                                          |
| 2.1 Backend config module (read, validate, expose mode)     | **Done**        | `backend/lib/sessionCompletionMode.js`: getSessionCompletionMode(), default operator, log on invalid/missing                    |
| 2.2 Optional config endpoint `GET /api/config`              | **Done**        | `backend/routes/configRoutes.js` + mount in server.js; auth via authenticate                                                    |
| 2.3 Operator UI: mode-driven stepwise/atomic + exitOverride | **Done**        | Implementation guide: "Frontend integration" — operator flows and exit-override (GET /api/config, stepwise vs atomic, override) |
| 2.4 Kiosk UI: exitFlow as primary exit path in kiosk mode   | **Done**        | Implementation guide: "Frontend integration" — kiosk uses POST .../exit as primary; override only for admin                     |
| 3.1 Automated tests (unit/integration) for both modes       | **Done**        | `sessionCompletionMode.test.js` (unit), `configRoutes.integration.test.js` (GET /api/config)                                    |
| 3.2 E2E/manual test scripts (guest + member, both modes)    | **Not started** | After UI and config in place                                                                                                    |
| 3.3 Deployment guidance for ops                             | **Not started** | Can be drafted after 1.2/2.1                                                                                                    |


### Grouped checklist

**Done**

- Requirements doc created, reviewed, and updated (default behavior, measurable outcomes, current workaround).
- Design doc created, reviewed, and updated (default `operator`, config endpoint shape/auth, recommended flows, hot-swap out of scope).
- Planning, implementation, and testing feature docs scaffolded.
- **Task 1.1:** Env var name finalized as `SESSION_COMPLETION_MODE`; requirements and design no longer tentative.
- **Task 1.2:** `SESSION_COMPLETION_MODE` added to `backend/.env.example` with comments.
- **Task 2.1:** `backend/lib/sessionCompletionMode.js` implemented (getSessionCompletionMode(), default `operator`, startup log if missing/invalid).
- **Task 1.3:** `docs/ai/implementation/knowledge-session.md` updated with "Session completion mode (operator vs kiosk)" section, env list, and Next Steps.
- **Task 2.2:** `GET /api/config` implemented via `backend/routes/configRoutes.js` (authenticate); returns `{ session_completion_mode }`.
- **Task 2.3:** Operator UI integration documented in `docs/ai/implementation/feature-session-completion-mode.md` (Frontend integration — operator flows, exit-override).
- **Task 2.4:** Kiosk UI integration documented in same doc (exit as primary path, override for admin only).
- **Task 3.1:** Unit tests `sessionCompletionMode.test.js` and integration tests `configRoutes.integration.test.js` added; both pass.

**In progress**

- None.

**Blocked**

- None.

**Newly discovered**

- None.

### Next steps (recommended order)

1. **Task 3.2** — Add/update E2E or manual test scripts for guest + member flows in both operator and kiosk modes.
2. **Task 3.3** — Document deployment guidance for ops (set env var, validate current mode).

### Risks and focus

- **Naming/scope creep:** Resolve 1.1 quickly so 1.2 and 2.1 can proceed without rework.
- **Frontend dependency:** Tasks 2.3 and 2.4 depend on UI ownership; confirm who wires operator/kiosk to the mode and whether 2.2 (config endpoint) is required for SPAs/kiosks before starting UI work.
- **Timeline:** No scope or timeline change; Phase 1 remains 0.5–1 day once 1.1 is decided.

**Summary (for standups/reports):** Session completion mode is implemented end-to-end: backend (env, config module, GET /api/config), knowledge and implementation docs, automated tests (sessionCompletionMode + config endpoint), and frontend integration guidance for operator and kiosk in the implementation guide. Remaining: E2E/manual scripts (3.2) and deployment guidance (3.3). Runtime hot-swap remains out of scope for V1.

---

## Task Breakdown

**What specific work needs to be done?**

### Phase 1: Foundation

- Task 1.1: Finalize env var name and allowed values (`SESSION_COMPLETION_MODE` vs `SESSION_COMPLETION_ACTOR`) and update docs accordingly
- Task 1.2: Add env var definition and comments to `backend/.env.example` and align `backend/.env` usage
- Task 1.3: Update `knowledge-session.md` and related docs to describe operator vs kiosk modes and which endpoints are used in each

### Phase 2: Core Features

- Task 2.1: Implement a small backend config module that reads, validates, and exposes the session completion mode
- Task 2.2: (Optional) Expose the mode via a lightweight config endpoint (or reuse existing config mechanism) for SPAs/kiosks
- Task 2.3: Update operator-facing UI configuration to:
  - Use stepwise exit or atomic exit based on the chosen UX, driven by the configured mode
  - Clearly surface `exitOverride` actions where appropriate (admin only)
- Task 2.4: Update kiosk UI configuration so that, in kiosk mode, exit kiosks use `exitFlow` as the primary exit path

### Phase 3: Integration & Polish

- Task 3.1: Add automated tests (unit/integration) that verify both modes:
  - Operator mode: flows complete only when the appropriate endpoint is called
  - Kiosk mode: atomic exitFlow behavior remains intact and documented
- Task 3.2: Add/update end-to-end or manual test scripts covering:
  - Guest flow and member flow in operator mode
  - Guest flow and member flow in kiosk mode
- Task 3.3: Document deployment guidance for ops (how to set the env var, how to validate the current mode)

## Dependencies

**What needs to happen in what order?**

- Task dependencies and blockers
  - Naming and semantics (Task 1.1) must be finalized before implementing config or updating `.env.example`.
  - Config module (Task 2.1) should exist before adding any config endpoint or frontend usage.
  - Frontend changes (Tasks 2.3–2.4) depend on having a reliable way to read the configured mode.
- External dependencies (APIs, services, etc.)
  - None beyond existing session API; no new external systems introduced.
- Team/resource dependencies
  - Coordination with whoever owns kiosk/operator UIs to wire up the new mode-aware behavior.

## Timeline & Estimates

**When will things be done?**

- Estimated effort per phase (rough):
  - Phase 1 (docs + env scaffolding): 0.5–1 day
  - Phase 2 (config module + UI wiring): 1–2 days
  - Phase 3 (tests + verification + ops docs): 1–2 days
- Target dates for milestones can be set by the team based on release cadence.
- Include a small buffer for clarifying mixed operator/kiosk deployment edge cases.

## Risks & Mitigation

**What could go wrong?**

- Technical risks
  - Misconfigured or missing env var leading to unexpected default behavior.
  - Frontends caching stale mode when deployments change configuration.
- Resource risks
  - Limited availability of UI developers to integrate the new mode into operator and kiosk clients.
- Dependency risks
  - If a config endpoint is introduced, other services might start relying on it; changes must remain backward compatible.
- Mitigation strategies
  - Provide a safe, documented default mode (likely `operator`) and log warnings on invalid values.
  - Document a clear rollout plan: update backend, then frontends, then ops documentation.
  - Version/configure any new config endpoint carefully and avoid breaking changes.

## Resources Needed

**What do we need to succeed?**

- Team members and roles
  - Backend engineer to add config + docs updates.
  - Frontend/kiosk engineer(s) to wire up UI flows.
  - Operations contact to validate that operator vs kiosk behavior matches real-world workflows.
- Tools and services
  - Existing dev/test environments for session flows.
- Infrastructure
  - Standard deployment pipeline able to propagate new env vars safely (staging → production).
- Documentation/knowledge
  - Existing `knowledge-session.md`, `knowledge-session-controller.md`, and this feature’s docs as the primary reference.

