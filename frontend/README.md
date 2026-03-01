# Parking Lot — Frontend (Electron + React)

Desktop app shell for the Parking Lot Management system. Connects to the backend API for Admin, kiosks, and guidance UIs.

## Prerequisites

- **Node.js** 18+ (LTS recommended)
- **npm** or **yarn**
- Backend running (see project root [README](../README.md)); default `http://localhost:3000`

## Install

```bash
cd frontend
npm install
```

## API base URL

Set the backend base URL via environment variable (no trailing slash):

- Copy the example env and edit:
  ```bash
  cp .env.example .env
  ```
- In `.env` set:
  ```
  VITE_API_URL=http://localhost:3000
  ```
- If you don't set it, the app defaults to `http://localhost:3000`.

## Run the app

From the **frontend** directory:

```bash
npm start
```

This starts the Vite dev server and opens the Electron window. Use the **Health check** button in the app to verify connectivity to the backend (`GET /` → `{ "status": "ok" }`).

**Alternative (two terminals):**

- Terminal 1: `npm run dev` (Vite only; default port 5173)
- Terminal 2: `npm run electron` (after Vite is up on port 5173)

## Scripts

| Script    | Description |
|-----------|-------------|
| `npm start` | Start Vite + Electron (dev); use this to run the app. |
| `npm run dev` | Start Vite dev server only. |
| `npm run electron` | Launch Electron (expects Vite on `http://localhost:5173` or built `dist/`). |
| `npm run build` | Build React app for production (`dist/`). |

## CORS

The renderer runs on `http://localhost:5173` (Vite dev server). If the backend has `CORS_ORIGINS` or `FRONTEND_URL` set, add `http://localhost:5173` so the health check and API calls succeed locally. With both unset, all origins are allowed.

## Custom title bar

The app uses a **frameless** Electron window with a custom title bar (`src/components/layout/TitleBar.jsx`). The title bar provides:

- **Left:** Menu button (logo + hamburger + expand indicator `›`/`‹`) — click toggles menu state; a follow-up feature can render a sidebar
- **Center:** App title (configurable via `title` prop)
- **Right:** Window controls (minimize, maximize, close)

The window is draggable via the title bar area. When running in a browser (non-Electron), window controls are hidden. See [docs/ai/design/feature-customized-electron-title-bar.md](../docs/ai/design/feature-customized-electron-title-bar.md) for the design spec.

## Design System

**All frontend UIs in this project must use the design system.**

- **Icons:** Phosphor Icons only (`@phosphor-icons/react`)
- **Typography:** Public Sans (primary), Barlow (secondary)
- **Grid/spacing:** 24px, 32px, 40px, 80px
- **Colors:** Primary, secondary, info, success, warning, error, grey scale — defined as CSS variables in `src/design-tokens.css`
- **Full reference:** [docs/ai/design/frontend-design-system.md](../docs/ai/design/frontend-design-system.md)

## API integration

- **Single source of truth:** [API handoff (docs/ai/implementation/api-handoff.md)](../docs/ai/implementation/api-handoff.md) — base URL, auth (JWT via `POST /api/admins/login`), all endpoints, error shape, CORS/credentials.
- **Auth:** Send `Authorization: Bearer <token>` on authenticated requests; obtain token via admin login.
- **Health:** `GET /` returns `{ "status": "ok" }`; the app uses this for the Health check button.

## Project structure

```
frontend/
├── electron/
│   ├── main.js              # Electron main process (frameless window, IPC for controls)
│   └── preload.js            # Exposes window.electronWindow (minimize, maximize, close, etc.)
├── src/
│   ├── components/          # Shared UI components
│   │   ├── ui/               # Primitives (Button, Input, Card, etc.)
│   │   └── layout/           # TitleBar (custom Electron chrome), Header, Sidebar, PageShell
│   ├── pages/                # Per-surface pages
│   │   ├── admin/            # Admin web (lots, zones, devices, users, ...)
│   │   ├── kiosk-entry/      # Entry kiosk (RFID → session)
│   │   ├── kiosk-exit/       # Exit kiosk (lookup, bill, payment)
│   │   └── guidance/         # Guidance/signage
│   ├── hooks/                # Custom React hooks
│   ├── services/             # API clients, auth
│   │   ├── api/
│   │   └── auth/
│   ├── contexts/             # React context providers
│   ├── routes/               # Route definitions
│   ├── utils/                # Helpers, formatters
│   ├── assets/               # Images, icons
│   ├── styles/               # Global CSS
│   ├── main.jsx              # React entry
│   ├── App.jsx               # Root component
│   ├── design-tokens.css     # Design system tokens
│   ├── index.css
│   └── README.md             # Detailed src layout
├── index.html
├── vite.config.js
├── .env.example              # VITE_API_URL
└── package.json
```
