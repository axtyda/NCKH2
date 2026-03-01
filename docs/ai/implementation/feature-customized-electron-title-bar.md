---
phase: implementation
title: Implementation — Customized Electron Title Bar
description: Technical notes for implementing the frameless window and custom title bar component.
---

# Implementation: Customized Electron Title Bar

**Status:** Implemented. Frameless window, preload API, IPC handlers, and TitleBar component are in place. Window controls (minimize, maximize, close) work in Electron; controls are hidden when running in browser. Menu button and expand indicator (`>`/`<`) toggle via `onMenuToggle`; menu panel content is a follow-up feature.

## Development Setup
**How do we get started?**

- Same as [feature-frontend-setup](feature-frontend-setup.md): `cd frontend`, `npm install`, `npm run start`.
- Ensure Electron loads the preload script; verify `window.electronWindow` exists in renderer DevTools when running under Electron.

## Code Structure
**How is the code organized?**

- **Main process:** `frontend/electron/main.js` — add `frame: false`, `webPreferences.preload: path.join(__dirname, 'preload.js')`, and `ipcMain` handlers.
- **Preload:** `frontend/electron/preload.js` (new file) — `contextBridge.exposeInMainWorld('electronWindow', { ... })`.
- **Component:** `frontend/src/components/layout/TitleBar.jsx` (or `TitleBar.jsx`) — React component with: left (logo + menu button with hamburger + `>`/`<` indicator), center (title), right (window controls).
- **Layout:** `App.jsx` — render `TitleBar` at top; main content in a flex container below.

## Implementation Notes
**Key technical details:**

### Frameless window

```js
// main.js
new BrowserWindow({
  frame: false,
  // ...
  webPreferences: {
    preload: path.join(__dirname, 'preload.js'),
    contextIsolation: true,
    nodeIntegration: false,
  },
});
```

### Preload API

- Expose only: `minimize`, `maximize`, `unmaximize`, `toggleMaximize`, `close`, `isMaximized`.
- Use `ipcRenderer.invoke('window:minimize')` etc.; main handles and calls `mainWindow.minimize()`.

### Title bar layout (wireframe)

- **Left:** Business logo (image or SVG) + hamburger icon + expand indicator. Indicator: `>` when `menuExpanded === false`, `<` when `menuExpanded === true`. Click toggles `menuExpanded` and invokes `onMenuToggle`.
- **Center:** Title text. Centered.
- **Right:** Minimize, maximize/restore, close buttons.

### Title bar CSS

- Container: `-webkit-app-region: drag;` (or `app-region: drag` with standard fallback).
- Logo+menu button and window control buttons: `-webkit-app-region: no-drag;` so they receive click events.

### Design tokens

- Use `var(--font-primary)`, `var(--color-grey-800)`, `var(--grid-xs)`, `var(--grid-sm)` from `design-tokens.css`.

## Integration Points
**How do pieces connect?**

- Main process ↔ Preload ↔ Renderer via IPC. No backend or API changes.
- TitleBar is a presentational component; parent can pass `title` prop or use React Context later.

## Error Handling
**How do we handle failures?**

- If `window.electronWindow` is undefined (browser mode), do not call methods; optionally hide or disable control buttons.

## Security Notes
**What security measures are in place?**

- Preload must not expose `require`, `process`, or `electron`. Only the six window control methods.
- Keep `contextIsolation: true` and `nodeIntegration: false`.
