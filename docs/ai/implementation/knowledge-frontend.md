## Overview

The `frontend` entry point is a desktop Electron + React shell for the Parking Lot Management system. It hosts Admin, Kiosk (entry/exit), and Guidance UIs, connects to the backend API (default `http://localhost:3000`), and enforces the project-wide design system (design tokens, typography, grid, Phosphor icons).

## Implementation Details

- **Runtime stack**: Electron (custom frameless window) + React 18 + Vite + MUI theme layer.
- **Entry flow**:
  - `index.html` mounts a root DOM node.
  - `src/main.jsx` creates the React root, applies the MUI `ThemeProvider` and `CssBaseline`, then renders `App`.
  - `src/App.jsx` renders a `TitleBar` plus a central surface that currently exposes:
    - A **Health check** action that calls `GET /` on the backend and displays status or error.
    - Navigation into **Checkbox Demo** and **Radio Demo` pages as design-system visual verification surfaces.
- **Electron integration**:
  - `electron/main.js` bootstraps a frameless Electron window and wires preload.
  - `electron/preload.js` exposes a `window.electronWindow` API used by `TitleBar` for minimize/maximize/close/isMaximized and maximize change events.
  - `TitleBar` (`src/components/layout/TitleBar.jsx`) detects Electron vs browser (`window.electronWindow`) and conditionally renders native-like window controls.
- **Design system enforcement**:
  - `src/design-tokens.css` defines CSS variables for typography, grid (`--grid-xs/sm/md/lg` → 24/32/40/80px), colors, and icon sizes.
  - `src/theme.js` maps these CSS variables into a MUI theme (palette, typography).
  - Primitive UI components in `src/components/ui` (e.g., `Button`, `Checkbox`, `Radio`) consume tokens via CSS classes and inline styles.
  - Layout components (e.g., `TitleBar`) hardcode design-system-compliant spacing, colors, and icon sizes using the same tokens.
- **Current surfaces**:
  - `src/pages/CheckboxDemo.jsx` and `src/pages/RadioDemo.jsx` are dedicated visual verification pages for the checkbox and radio primitives, matching reference PNGs under `src/assets/`.
  - `src/pages/admin`, `src/pages/kiosk-entry`, `src/pages/kiosk-exit`, and `src/pages/guidance` are stubbed via structure/docs and intended to host full feature flows later.

## Dependencies

**Internal dependencies (depth ~3 from `main.jsx`/`App.jsx`):**

- `src/main.jsx`
  - Imports React, ReactDOM, `ThemeProvider`, `CssBaseline`.
  - Depends on `src/theme.js` for the MUI theme.
  - Renders `src/App.jsx`.
- `src/App.jsx`
  - Imports `TitleBar` from `src/components/layout/TitleBar.jsx`.
  - Imports `Button` from `src/components/ui/Button.jsx`.
  - Imports `CheckboxDemo` and `RadioDemo` from `src/pages/CheckboxDemo.jsx` and `src/pages/RadioDemo.jsx`.
  - Imports project logo from `src/assets/Logo_Dai_hoc_Can_Tho.svg`.
- `src/components/layout/TitleBar.jsx`
  - Uses multiple icons from `@phosphor-icons/react` and `TitleBar.css`.
  - Calls `window.electronWindow.*` (minimize, toggleMaximize, close, isMaximized, onMaximizeChange) provided by the Electron preload script.
- `src/components/ui/Button.jsx`
  - Pure React component using `Button.css`.
  - No external libraries beyond React.
- `src/components/ui/Checkbox.jsx`
  - Uses `Check` from `@phosphor-icons/react` and design-system-driven CSS (`Checkbox.css`).
  - Exposes controlled/uncontrolled APIs driven by `checked`, `defaultChecked`, and `onChange`.
- `src/components/ui/Radio.jsx`
  - Uses `Radio.css`, supports controlled and uncontrolled usage with `checked`, `defaultChecked`, and `onChange`.
- `src/pages/*Demo.jsx`
  - Compose the primitives into grouped sections (DEFAULT, COLOR, STATES, SIZE, CASES) for manual/visual testing.

**External packages and systems:**

- `react`, `react-dom`: Core UI library and renderer.
- `@mui/material`: Theme provider and baseline styling, customized via CSS variables.
- `@phosphor-icons/react`: Single icon source for all UI icons.
- `electron`: Desktop shell, with preload exposing `window.electronWindow`.
- Backend API at `VITE_API_URL` (or `http://localhost:3000`) providing:
  - `GET /` health check (expected `{ "status": "ok" }`).
  - Future authenticated admin and kiosk endpoints defined in `docs/ai/implementation/api-handoff.md`.

## Visual Diagrams

```mermaid
flowchart TD
    subgraph Electron Shell
      Main[electron/main.js] --> Preload[electron/preload.js]
      Preload --> Renderer[frontend Vite app]
    end

    Renderer -->|mounts| MainJS[src/main.jsx]
    MainJS -->|ThemeProvider + CssBaseline| App[src/App.jsx]
    App --> TitleBar[src/components/layout/TitleBar.jsx]
    App --> HealthCheck[Health check UI]
    App --> CheckboxDemoPage[src/pages/CheckboxDemo.jsx]
    App --> RadioDemoPage[src/pages/RadioDemo.jsx]

    TitleBar -->|window controls| ElectronWindow[window.electronWindow]

    subgraph Design System
      Tokens[src/design-tokens.css]
      Theme[src/theme.js]
      Button[src/components/ui/Button.jsx]
      Checkbox[src/components/ui/Checkbox.jsx]
      Radio[src/components/ui/Radio.jsx]
    end

    MainJS --> Theme
    Theme --> Tokens
    Button --> Tokens
    Checkbox --> Tokens
    Radio --> Tokens
```

## Additional Insights

- The current `App` is intentionally minimal and serves as:
  - A **connectivity harness** to validate backend reachability via the health check.
  - A **sandbox** for validating UI primitives against design/reference assets.
- The structure in `src/README.md` and folder-level READMEs for `components`, `pages`, `routes`, `contexts`, `services`, `hooks`, and `utils` already codifies a clear layering: primitives → layout → pages → routes.
- Electron integration is cleanly isolated to `electron/` and `TitleBar`, making it straightforward to:
  - Run the React app purely in a browser (without window controls).
  - Extend the preload API without leaking Electron specifics throughout the React tree.

## Metadata

- **Entry point documented**: `frontend` (Electron + React shell)
- **Primary files**: `frontend/README.md`, `src/main.jsx`, `src/App.jsx`, `src/components/layout/TitleBar.jsx`, `src/components/ui/{Button,Checkbox,Radio}.jsx`, `src/pages/{CheckboxDemo,RadioDemo}.jsx`, `src/theme.js`, `src/design-tokens.css`.
- **Depth**: High-level app entry, with dependency analysis to ~3 levels from `main.jsx` and `App.jsx`.
- **Related docs**:
  - `docs/ai/design/frontend-design-system.md`
  - `docs/ai/design/feature-button-components.md`
  - `docs/ai/design/feature-checkbox-component.md`
  - `docs/ai/design/feature-radio-component.md`
  - `docs/ai/design/feature-customized-electron-title-bar.md`
  - `docs/ai/implementation/api-handoff.md`
- **Analysis date**: 2026-03-17

## Next Steps

- **Routes & navigation**: Implement actual route definitions under `src/routes/` and wire them into `App` so Admin, Kiosk Entry/Exit, and Guidance surfaces become navigable.
- **Feature pages**: Flesh out pages under `src/pages/admin`, `src/pages/kiosk-entry`, `src/pages/kiosk-exit`, and `src/pages/guidance` following the API handoff and design system.
- **Contexts & services**: Introduce auth and app configuration contexts plus typed API clients under `src/services/api` and `src/services/auth`, then thread them into pages via hooks.
- **Testing**: Expand unit/integration tests (building on existing Radio tests and Playwright specs) to cover app shell behavior, Electron window interactions (where possible), and critical flows once implemented.

