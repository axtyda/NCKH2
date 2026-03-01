---
phase: requirements
title: Frontend Setup — Electron-Based Blank App
description: Establish a blank Electron frontend so frontend developers can build Admin/kiosk/guidance UIs against the existing backend API.
---

# Requirements: Frontend Setup

## Problem Statement

**What problem are we solving?**

- The backend for the parking lot management system is complete and the [API handoff](../implementation/api-handoff.md) has been created.
- There is no frontend application yet. Frontend developers need a runnable, blank application shell (Electron-based) to start building the four surfaces: **Admin web**, **Entry kiosk**, **Exit kiosk**, and **Guidance/signage**.
- Without this setup, developers cannot run a local app, connect to the API, or iterate on UI with a consistent stack.

**Who is affected?** Frontend developers and the team moving from backend-only to full-stack delivery.

**Current situation:** Backend runs (e.g. Node on port 3000); no Electron or frontend app exists in the repo.

## Goals & Objectives

**What do we want to achieve?**

- **Primary:** Deliver a minimal, blank Electron app that runs on the desktop, loads a blank or placeholder UI, and can be configured to talk to the existing backend (base URL, JWT auth).
- **Secondary:** Document how to run the app, set API base URL, and where to plug in login and API calls per the handoff doc.
- **Non-goals (out of scope for this feature):** Full Admin/kiosk/guidance UIs, real login flow, Socket.IO integration, or production packaging. This is scaffolding only.

## User Stories & Use Cases

**How will users (frontend developers) interact with the solution?**

- As a **frontend developer**, I want to **clone the repo and run a blank Electron app** so that I have a known-good environment to start building UI.
- As a **frontend developer**, I want **a configurable API base URL** (e.g. `http://localhost:3000`) so that I can point the app at the backend without code changes.
- As a **frontend developer**, I want **clear documentation** that references the API handoff so that I know how to implement login, JWT, and endpoints.
- As a **frontend developer**, I want **a blank or minimal shell** (e.g. one window, one page) so that I can add routes and screens without fighting an existing UI.

**Edge cases:** Dev vs production base URL; CORS and `credentials: true` when calling the backend from the Electron renderer.

## Success Criteria

**How will we know when we're done?**

- Electron app starts from a single command (e.g. `npm run start` or `npm run electron`) from the frontend directory.
- App shows a minimal window with placeholder content (e.g. "Frontend — connect to API").
- API base URL is configurable via env or config file; app can call `GET /` (health) and receive `{ "status": "ok" }`.
- README or implementation doc explains: how to run, where to set API URL, and link to [api-handoff.md](../implementation/api-handoff.md).
- No existing backend or sim-device code is modified; frontend lives in **`frontend/`**.

## Constraints & Assumptions

**What limitations do we need to work within?**

- **Technical:** Electron-based; renderer uses **React**. App directory: **`frontend/`**.
- **Business:** Must align with backend auth (JWT via `POST /api/admins/login`) and CORS/credentials as described in the handoff.
- **Assumptions:** Backend runs on configurable port (e.g. 3000); frontend devs have Node/npm available; one Electron app can later host multiple "modes" or windows for Admin vs kiosks.

## Questions & Open Items

**What do we still need to clarify?**

- ~~Preferred renderer stack~~ → **Resolved:** React.
- ~~Exact folder name~~ → **Resolved:** `frontend/`.
- ~~Placeholder login screen~~ → **Resolved:** Not included; strictly blank page.

