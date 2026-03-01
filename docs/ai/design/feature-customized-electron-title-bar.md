---
phase: design
title: Design — Customized Electron Title Bar
description: Architecture for a frameless Electron window with a custom title bar that matches the frontend design system.
---

# Design: Customized Electron Title Bar

## Key Design Documents

- **[Frontend Design System](frontend-design-system.md)** — Typography (Public Sans, Barlow), grid (24/32/40/80px), and color tokens. The custom title bar **must** use these tokens.
- **Wireframe:** `frontend/src/assets/electron-title-bar-wireframe.png` — Left = business logo (doubles as menu button) with hamburger + expand indicator (`>`/`<`); Center = app title; Right = minimize, maximize, close.
- **Approved Phosphor icons (title bar):** Menu = `List`, `CaretRight` (collapsed), `CaretLeft` (expanded). Window controls = `Minus`, `CornersOut` (maximize), `CornersIn` (restore), `X` (close). Use `@phosphor-icons/react`.

## Architecture Overview
**What is the high-level system structure?**

- Electron main process creates a **frameless** `BrowserWindow`. The renderer (React) renders a custom title bar as the top-most UI element. Window control actions (minimize, maximize, close) are invoked from the renderer via IPC through a preload script.

```mermaid
graph TD
  subgraph Main["Main Process"]
    BW[BrowserWindow frame:false]
    IPC[ipcMain handlers]
    BW --> IPC
  end
  subgraph Renderer["Renderer Process"]
    TB[TitleBar Component]
    TB -->|ipcRenderer.invoke| Preload
  end
  subgraph Preload["Preload Script"]
    Preload -->|contextBridge| Renderer
    Preload -->|ipcRenderer| IPC
  end
  IPC -->|minimize/maximize/close| BW
```

- **Key components:** (1) Main process — frameless window, IPC handlers; (2) Preload — exposes `window.electronWindow` (or similar) with `minimize()`, `maximize()`, `close()`; (3) Renderer — `TitleBar` React component with draggable region and control buttons.
- **Diagram scope:** The diagram above shows the window-control flow (IPC). The menu button and logo are renderer-only UI; no IPC is used for menu toggle—the parent receives `onMenuToggle` and may render a sidebar or panel in a follow-up feature.

## Data Models
**What data do we need to manage?**

- **No persistent data.** The title bar displays and manages:
  - **Title:** string, configurable (e.g. via React Context, prop, or `document.title`). Default: "Parking Lot" or "Parking Lot — Frontend".
  - **Maximized state:** boolean, for toggling maximize/restore button icon. Obtained via `window.electronWindow?.isMaximized()` or IPC.
  - **Menu expanded state:** boolean, for toggling the expand indicator (`>` when collapsed, `<` when expanded). Managed by TitleBar or parent; used to drive the indicator and any collapsible sidebar.

## API Design
**How do components communicate?**

- **Internal (IPC):** Preload exposes a minimal API to the renderer:

  | Method | Purpose |
  |--------|---------|
  | `minimize()` | Minimize the window |
  | `maximize()` | Maximize the window |
  | `unmaximize()` | Restore from maximized |
  | `toggleMaximize()` | Toggle between maximized/restored |
  | `close()` | Close the window |
  | `isMaximized()` | Returns boolean (for button icon) |

- **Renderer:** Calls `window.electronWindow.minimize()`, etc., from the TitleBar component. No direct Node/Electron imports in renderer.

- **TitleBar component API (props):**

  | Prop | Type | Required | Default | Description |
  |------|------|----------|---------|-------------|
  | `title` | string | No | "Parking Lot" | Centered app title text |
  | `logo` | string \| ReactNode | No | placeholder | Logo image path (e.g. from `frontend/src/assets/`) or React node. If absent, use placeholder (hamburger-only or generic icon) |
  | `menuExpanded` | boolean | No | false | Drives expand indicator: `>` when false, `<` when true |
  | `onMenuToggle` | (expanded: boolean) => void | No | — | Called when menu button is clicked. Parent or follow-up feature handles menu panel; this feature only provides the trigger and indicator |

- **Dragging:** Use `-webkit-app-region: drag` on the title bar content area and `-webkit-app-region: no-drag` on buttons so the window can be dragged but buttons remain clickable.

## Component Breakdown
**What are the major building blocks?**

| Component | Responsibility |
|-----------|----------------|
| **Main process** | Create `BrowserWindow` with `frame: false`; register `ipcMain` handlers for `window:minimize`, `window:maximize`, `window:unmaximize`, `window:close`, `window:isMaximized`. |
| **Preload script** | Use `contextBridge.exposeInMainWorld` to expose `window.electronWindow` with the methods above. Forward calls to `ipcRenderer.invoke`. |
| **TitleBar component** | React component; renders (1) left: business logo + menu button with Phosphor hamburger (`List`) and expand indicator (`CaretRight`/`CaretLeft`), (2) center: app title, (3) right: window controls (Phosphor: `Minus`, `CornersOut`, `CornersIn`, `X`). Draggable region; uses design tokens. Phosphor icons only. Manages or receives `menuExpanded` state for indicator. |
| **Layout** | App shell wraps `TitleBar` at top; main content below. Ensure no overlap and correct flex/block layout. |

### TitleBar UI structure (per wireframe)

| Section | Content | Notes |
|--------|---------|------|
| **Left** | Business logo + menu button | Logo provided via `logo` prop; if absent, use placeholder (hamburger-only or generic icon). Logo doubles as menu trigger. Contains: Phosphor hamburger icon (`List`) + expand indicator (`CaretRight` when collapsed, `CaretLeft` when expanded). Click invokes `onMenuToggle`; the parent or a follow-up feature renders the menu panel—this feature does not implement menu content. Use **Phosphor icons only** per design system. |
| **Center** | Application title | "APP TITLE" / "Parking Lot — Admin". Centered. |
| **Right** | Window controls | Minimize (`Minus`), Maximize (`CornersOut`), Restore (`CornersIn`), Close (`X`). **Must follow [frontend design system](frontend-design-system.md):** Phosphor icons only; colors from `--color-grey-*`; spacing from `--grid-xs`/`--grid-sm`; no hardcoded hex or pixel values. |

- **Height:** ~32–40px to match design grid (`--grid-xs` or `--grid-sm`).
- All interactive elements (logo+menu button, window controls) use `-webkit-app-region: no-drag`; the remaining title bar area uses `drag` for window movement.

### Window control design compliance

Window control buttons (minimize, maximize, close) **must strictly follow** the [frontend design system](frontend-design-system.md):

| Requirement | Implementation |
|-------------|----------------|
| **Icons** | Phosphor only: `Minus`, `CornersOut` (maximize), `CornersIn` (restore from maximized), `X` (close). Use `@phosphor-icons/react`. |
| **Colors** | CSS variables: `--color-grey-600` default, `--color-grey-800` hover; optionally `--color-error-main` for close hover. No hex values. |
| **Spacing** | Button size and gaps use `--grid-xs` (24px) or `--grid-sm` (32px). Padding, margins from design tokens. |
| **Typography** | N/A for icon-only buttons; surrounding layout uses `--font-primary`. |

## Design Decisions
**Why did we choose this approach?**

- **Frameless + custom bar:** Standard Electron pattern; gives full control over look and feel. Alternative (e.g. `titleBarStyle: 'hiddenInset'` on macOS) is platform-specific and harder to unify.
- **IPC for controls:** Required when `nodeIntegration: false` and `contextIsolation: true`; keeps renderer safe and explicit.
- **`-webkit-app-region`:** Built-in, no extra dependencies. Buttons use `no-drag` so they receive clicks.
- **Unified design across platforms:** One title bar layout for Windows, macOS, Linux. Simpler to maintain than platform-specific variants.

**Alternatives considered:** `electron-titlebar` or similar packages — possible but adds a dependency; custom implementation is small and keeps full control over design tokens. Native `titleBarStyle` on macOS — rejected for consistency.

## Non-Functional Requirements
**How should the system perform?**

- **Performance:** Title bar renders immediately; no noticeable delay. IPC calls are synchronous from the user's perspective.
- **Scalability:** N/A for this feature. Title bar is fixed UI with no dynamic scaling or data loading.
- **Security:** Preload exposes only the methods above; no `require` or `process` in renderer. Existing `contextIsolation` and `nodeIntegration: false` stay.
- **Accessibility:** Window control buttons must have `aria-label` (e.g. "Minimize", "Maximize", "Close"). The menu button must have `aria-label="Toggle menu"` (or equivalent) and `aria-expanded={menuExpanded}`. Keyboard operation is secondary.
- **Reliability:** If preload/IPC is missing (e.g. running in browser), component should degrade gracefully (hide or disable controls) without crashing.
