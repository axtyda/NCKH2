---
phase: design
title: Design — Frontend Setup (Electron Blank App)
description: Architecture for a minimal Electron app that connects to the parking lot backend API.
---

# Design: Frontend Setup

## Architecture Overview
**What is the high-level system structure?**

- One Electron application in **`frontend/`**. Main process starts the app and creates a window; renderer loads a minimal React app and will call the backend API.

```mermaid
graph TD
  User --> Electron
  subgraph Electron
    Main[Main Process]
    Renderer[Renderer Process / WebView]
    Main -->|loads| Renderer
  end
  Renderer -->|HTTP + JWT| Backend[Backend API]
  Backend --> DB[(MongoDB)]
```

- **Key components:** (1) Electron main process — window creation, optional menu; (2) Renderer — **React** app (minimal shell); (3) Config — API base URL (env or config file); (4) Optional API client module — fetch wrapper with base URL and `Authorization: Bearer <token>`.
- **Technology:** Electron (current LTS); renderer uses **React** with a build tool (e.g. Vite) for dev and production.

## Data Models
**What data do we need to manage?**

- **No persistent data in the app for "blank" phase.** Optional: store API base URL and/or JWT in memory or localStorage for dev; token comes from `POST /api/admins/login` per [API handoff](../implementation/api-handoff.md).
- **Backend data models** (lots, zones, sessions, etc.) are defined by the backend; frontend will consume them via API responses as documented in the handoff.

## API Design
**How do components communicate?**

- **External API:** Backend REST API. Base URL configurable (e.g. `http://localhost:3000`). All authenticated routes require header: `Authorization: Bearer <jwt>`.
- **Obtain JWT:** `POST /api/admins/login` with `{ "user_name", "password" }` → response `data.token`.
- **Health check:** `GET /` → `{ "status": "ok" }`.
- **Request/response format:** JSON; error shape `{ message, error?, stack?, errors? }`. Frontend must send `credentials: true` if using cookie-based auth (handoff).
- **Internal interface:** Optional `apiClient` in renderer: `getBaseUrl()`, `setToken(token)`, `get(path)`, `post(path, body)`, etc., reading base URL from config.

## Component Breakdown
**What are the major building blocks?**

| Component | Responsibility |
|-----------|----------------|
| **Main process** | Create BrowserWindow, load renderer URL/file, handle app lifecycle (quit, window close). |
| **Renderer** | React app with minimal UI (title + placeholder text); optional: config display, "Health check" button that calls `GET /`. |
| **Config** | API base URL from `process.env` (e.g. `VITE_API_URL` or `ELECTRON_API_URL`) or config file; main can expose via preload or renderer reads from build env. |
| **Optional API client** | Module that uses base URL + JWT and exposes `get`, `post`, etc. for use when building real screens. |

- **No database** in the Electron app. No third-party integrations in the blank app beyond the existing backend.

## Design Decisions
**Why did we choose this approach?**

- **Electron:** Enables desktop deployment for Admin and kiosks; same codebase can later differentiate by window or mode. Blank app is the smallest viable shell.
- **Configurable base URL:** Supports dev (localhost) vs staging/production without code changes.
- **Minimal renderer:** Keeps "frontend setup" scope small; real UI (login, lots, zones, etc.) is built in follow-up work using the handoff.
- **Single directory:** Keeps frontend separate from `backend/` and `sim-device/` for clear ownership and scripts.

**Alternatives considered:** Browser-only SPA without Electron — rejected because kiosks and signage are better served by a desktop app. Renderer stack: **React** selected for consistency with future Admin/kiosk screens.

## Non-Functional Requirements
**How should the system perform?**

- **Performance:** App must start and show a window in a few seconds; no heavy work in main process at startup.
- **Scalability:** N/A for blank phase; will address when adding real features (routing, data loading, multiple windows).
- **Security:** Do not store passwords; store JWT only in memory or secure storage when implemented. Use env or config for API URL, not hardcoded secrets.
- **Reliability:** If backend is down, health check or API calls should fail gracefully (show error or message in UI), not crash the app.
