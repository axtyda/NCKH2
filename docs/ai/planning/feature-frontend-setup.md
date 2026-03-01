---
phase: planning
title: Planning — Frontend Setup (Electron Blank App)
description: Task breakdown and implementation order for the Electron frontend scaffold.
---

# Planning: Frontend Setup

## Milestones
**What are the major checkpoints?**

- [x] **M1:** Electron app runs locally and opens a window with placeholder content.
- [x] **M2:** API base URL is configurable; app can call backend health check (`GET /`) and display result.
- [x] **M3:** Documentation complete (README + link to API handoff); frontend developer can run app and start integrating.

## Task Breakdown
**What specific work needs to be done?**

### Phase 1: Foundation
- [x] **Task 1.1:** Create `frontend/` directory with `package.json`, Electron dependency, and main process entry (e.g. `main.js` or `src-main/main.js`) that creates a single BrowserWindow and loads the renderer.
- [x] **Task 1.2:** Add React renderer: Vite + React setup with minimal placeholder (e.g. "Frontend — connect to API"); Electron loads dev server URL in development.
- [x] **Task 1.3:** Add npm scripts: e.g. `start` or `electron` to launch the app; document in README.

### Phase 2: API Configuration & Health Check
- [x] **Task 2.1:** Define API base URL via environment variable or config file (e.g. `.env` with `VITE_API_URL=http://localhost:3000` or `apiUrl` in a small config module). Ensure renderer can read it (e.g. via Vite import.meta or preload).
- [x] **Task 2.2:** Implement a simple health check in the renderer (e.g. button or on-load): `fetch(baseUrl + '/')`, display `status` from response or error message. Proves connectivity to backend.
- [ ] **Task 2.3:** (Optional) Add a minimal API client helper (base URL + optional JWT setter) for future use; not required for "blank" if health check is done with raw fetch.

### Phase 3: Documentation & Handoff
- [x] **Task 3.1:** Write or update `frontend/README.md`: how to install deps, run the app, set API base URL, and where to find the [API handoff](../../implementation/api-handoff.md) (auth, endpoints, CORS).
- [x] **Task 3.2:** Add a short "Frontend setup" section or link in project root README (if exists) pointing to the frontend directory and the handoff doc.
- [x] **Task 3.3:** Optional: add a note in `docs/ai/implementation/feature-frontend-setup.md` with dev setup steps and pointers to api-handoff.

## Dependencies
**What needs to happen in what order?**

- Task 1.1 → 1.2 → 1.3 (Electron shell first, then renderer, then scripts).
- Task 2.1 depends on 1.2 (renderer exists); Task 2.2 depends on 2.1.
- Task 3.x can be done in parallel with or after Phase 2.
- **External:** Backend must be runnable (e.g. `npm run start` in `backend/`) for health check verification; no backend code changes required.

## Timeline & Estimates
**When will things be done?**

- **Phase 1:** ~0.5–1 day (Electron scaffold is standard).
- **Phase 2:** ~0.25–0.5 day (config + one fetch call).
- **Phase 3:** ~0.25 day (README and links).
- **Total:** ~1–2 days for one developer.

## Progress & status
**Last updated:** Plan executed; frontend app implemented.

| Task | Status | Notes |
|------|--------|-------|
| **M1** | Done | Electron + Vite + React; `npm start` opens window with placeholder |
| **M2** | Done | `VITE_API_URL` in `.env`; Health check button calls `GET /` and shows result |
| **M3** | Done | `frontend/README.md` and root README section + handoff link |
| 1.1 Create `frontend/` + Electron main | Done | `electron/main.js`, `package.json` |
| 1.2 React renderer (Vite + placeholder) | Done | Vite + React, `src/App.jsx` |
| 1.3 npm scripts + README mention | Done | `start`, `dev`, `electron`, `build`; README in Phase 3 |
| 2.1 API base URL config | Done | `.env.example` + `import.meta.env.VITE_API_URL` |
| 2.2 Health check in renderer | Done | Button in `App.jsx`; fetch and display status/error |
| 2.3 Optional API client | Not started | Optional; skipped for blank phase |
| 3.1 `frontend/README.md` | Done | Install, run, API URL, handoff link |
| 3.2 Root README frontend section | Done | "Frontend (Electron + React)" section |
| 3.3 Implementation doc note | Done | `docs/ai/implementation/feature-frontend-setup.md` exists |

**Done:** All Phase 1–3 tasks except optional 2.3. Milestones M1, M2, M3 complete.  
**In progress:** None.  
**Blocked:** None.  
**Newly discovered:** None.

**Design system:** All frontend icons must use **Phosphor** only (`@phosphor-icons/react`). See [frontend-design-system.md](../../design/frontend-design-system.md).

## Current state summary
**State:** Implementation complete. `frontend/` contains Electron main process, Vite+React renderer, configurable API base URL (`VITE_API_URL`), health check button, and documentation. Run `cd frontend && npm install && npm start` to launch; ensure backend is running for health check. **Risks:** CORS (backend must allow `http://localhost:5173`); Electron+Vite dev/prod loading documented. **Upcoming focus:** Build real screens (Admin, kiosks, guidance) using the API handoff. **Scope/timeline:** Delivered as planned.

---

## Risks & Mitigation
**What could go wrong?**

- **CORS:** Backend must allow origin of the Electron renderer (e.g. `file://` or `http://localhost` if using dev server). Mitigation: confirm backend CORS config includes the renderer origin; handoff already states CORS is config-driven.
- **Node/Electron version:** Mitigation: document required Node version and use current Electron LTS.
- **Path/build:** If using a bundler (e.g. Vite), ensure Electron loads the built renderer correctly in dev and prod. Mitigation: start with simplest approach (static HTML) and add build step only if needed.

## Resources Needed
**What do we need to succeed?**

- Node.js and npm (or yarn) on dev machines.
- Backend running for integration check.
- [API handoff](../../implementation/api-handoff.md) as the single source of truth for endpoints and auth.
