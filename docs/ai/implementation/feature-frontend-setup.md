---
phase: implementation
title: Implementation — Frontend Setup (Electron Blank App)
description: How to implement and run the Electron frontend; references API handoff for integration.
---

# Implementation: Frontend Setup

## Development Setup
**How do we get started?**

- **Prerequisites:** Node.js (LTS), npm or yarn. Backend should run separately (e.g. `cd backend && npm run start`).
- **Frontend install:** From repo root, `cd frontend` (or chosen directory), then `npm install`.
- **Run app:** `npm run start` (or `npm run electron`) from the frontend directory.
- **API base URL:** Set via env (e.g. `VITE_API_URL=http://localhost:3000`) or config file; see README in frontend directory.
- **First backend check:** Ensure backend health responds: `curl http://localhost:3000/` → `{ "status": "ok" }`.

## Code Structure
**How is the code organized?**

- **Directory:** **`frontend/`** at repo root, sibling to `backend/` and `sim-device/`.
- **Main process:** Entry point (e.g. `main.js` or `src-main/main.js`) — create `BrowserWindow`, load renderer (Vite dev server URL in dev), handle `app.whenReady()` and window close.
- **Renderer:** **React** app (Vite template or minimal setup); placeholder content for "blank" phase.
- **Config:** Env or small module (e.g. `config.js`) exposing `apiBaseUrl`; renderer reads via build tool (e.g. `import.meta.env.VITE_API_URL`) or preload script.
- **Naming:** Use existing project conventions; no backend or sim-device files modified.

## Implementation Notes
**Key technical details:**

### API integration (handoff)
- **Single source of truth:** [API handoff (api-handoff.md)](api-handoff.md) — base URL, auth (JWT via `POST /api/admins/login`), all endpoints, error shape, CORS/credentials.
- **Auth:** Store JWT in memory (or secure storage later); send header `Authorization: Bearer <token>` on every request except login.
- **Health:** `GET /` returns `{ "status": "ok" }`; use for connectivity check in the blank app.

### Patterns
- Keep main process thin; no business logic in main except window lifecycle.
- Renderer: one page or one route for "blank"; add routing later when building Admin/kiosk screens.
- Prefer env-based config for API URL so dev/staging/prod can differ without code change.

## Integration Points
**How do pieces connect?**

- **Backend:** HTTP only (REST). Base URL configurable; no Socket.IO or WebSocket required for the blank app.
- **Electron:** Main loads renderer; renderer uses `fetch` (or API client) to call backend. If CORS blocks `file://`, use a dev server (e.g. Vite) so origin is `http://localhost:port`.

## Error Handling
**How do we handle failures?**

- Health check: on fetch failure, show a short message (e.g. "Cannot reach API at …") in the renderer; do not crash.
- Backend error shape: `{ message, error?, errors? }`; display `message` (or first validation error) to user when building real UI.

## Performance Considerations
**How do we keep it fast?**

- Blank app: no heavy work; window should open quickly. Lazy-load or code-split when adding real features.

## Security Notes
**What security measures are in place?**

- Do not hardcode API URL or credentials; use env or config.
- JWT in memory only for blank phase; later consider secure storage for token.
- Follow handoff: send `credentials: true` if backend uses cookies; otherwise Bearer token is sufficient.
