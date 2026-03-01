---
phase: planning
title: Planning — Customized Electron Title Bar
description: Task breakdown and implementation order for the custom Electron title bar.
---

# Planning: Customized Electron Title Bar

## Milestones
**What are the major checkpoints?**

- [x] **M1:** Frameless window with custom title bar renders; layout matches wireframe (left: logo+menu, center: title, right: window controls); window is draggable.
- [x] **M2:** Menu button toggles expand indicator (`>`/`<`); window controls (minimize, maximize, close) work correctly on Windows and macOS (and Linux if tested).
- [x] **M3:** Title bar uses design system tokens; layout is documented; no regressions to existing app behavior.

## Task Breakdown
**What specific work needs to be done?**

### Phase 1: Frameless Window & Preload
- [x] **Task 1.1:** Update `frontend/electron/main.js`: set `frame: false` (and `titleBarStyle` if needed on macOS), ensure `webPreferences.preload` points to a preload script.
- [x] **Task 1.2:** Create preload script (e.g. `frontend/electron/preload.js`): expose `window.electronWindow` via `contextBridge` with `minimize`, `maximize`, `unmaximize`, `toggleMaximize`, `close`, `isMaximized`.
- [x] **Task 1.3:** Register `ipcMain` handlers in main process for the above operations; implement `isMaximized` query (can use `mainWindow.isMaximized()`).

### Phase 2: Title Bar Component
- [x] **Task 2.1:** Create `TitleBar` React component in `frontend/src/components/` (e.g. `TitleBar.jsx` or `layout/TitleBar.jsx`). Structure per wireframe: (1) left: logo + menu button (hamburger + expand indicator `>`/`<`), (2) center: app title, (3) right: window controls.
- [x] **Task 2.2:** Implement menu button: business logo/image + hamburger icon; expand indicator shows `>` when menu collapsed, `<` when expanded. Toggle `menuExpanded` state on click; expose `onMenuToggle` callback for parent to show/hide sidebar or menu panel.
- [x] **Task 2.3:** Style with design tokens: `--font-primary`, `--color-grey-*`, `--grid-xs`/`--grid-sm`. Window controls must follow frontend design guideline (Phosphor icons only, CSS variables, no hardcoded values). Use `-webkit-app-region: drag` on container, `no-drag` on logo+menu button and window controls. Add `aria-label` for accessibility.
- [x] **Task 2.4:** Wire window control buttons to `window.electronWindow` methods; handle `isMaximized` to toggle maximize/restore icon. Add graceful fallback when `electronWindow` is undefined (e.g. dev in browser).

### Phase 3: Integration & Layout
- [x] **Task 3.1:** Integrate `TitleBar` into `App.jsx` (or root layout): render at top; ensure main content fills remaining space (flex or similar).
- [x] **Task 3.2:** Add optional title prop or context so future screens can set the title (e.g. "Parking Lot — Admin"). Default to current app title.
- [x] **Task 3.3:** Update `frontend/README.md` and implementation doc with notes on the custom title bar; verify dev and prod builds work.

## Dependencies
**What needs to happen in what order?**

- Task 1.1 → 1.2 → 1.3 (main process and preload first).
- Task 2.1 depends on 1.2 (preload API must exist for window control buttons). Tasks 2.2–2.4 can proceed with 2.1.
- Task 3.x depends on 2.x (component must exist before integration).
- **External:** No backend or API changes. Builds on existing frontend setup ([feature-frontend-setup](feature-frontend-setup.md)).

## Timeline & Estimates
**When will things be done?**

- **Phase 1:** ~0.25–0.5 day (frameless + preload + IPC).
- **Phase 2:** ~0.75 day (component with logo+menu button, expand indicator, styling, window control wiring).
- **Phase 3:** ~0.25 day (integration + docs).
- **Total:** ~1 day for one developer.

## Risks & Mitigation
**What could go wrong?**

- **Platform differences:** Windows places close on right; macOS traffic lights on left. Mitigation: use unified right-side layout for all platforms; document if macOS users prefer native traffic lights (future enhancement).
- **Security:** Preload must not expose `require` or `process`. Mitigation: expose only the six methods; follow Electron security best practices.
- **Dev server:** In browser (non-Electron) mode, `window.electronWindow` will be undefined. Mitigation: guard all calls; optionally hide or disable title bar when not in Electron.

## Progress & status
**Last updated:** Implementation complete. All phases done.

| Task | Status | Notes |
|------|--------|-------|
| **M1** | Done | Frameless window + title bar layout |
| **M2** | Done | Menu indicator + window controls |
| **M3** | Done | Design tokens + docs |
| 1.1 Frameless + preload path | Done | `main.js` updated with `frame: false`, preload path |
| 1.2 Create preload script | Done | `frontend/electron/preload.js` exposes `electronWindow` |
| 1.3 Register ipcMain handlers | Done | IPC handlers for minimize, maximize, close, isMaximized |
| 2.1 Create TitleBar component | Done | `TitleBar.jsx` in `components/layout/` |
| 2.2 Menu button + expand indicator | Done | List + CaretRight/CaretLeft; `onMenuToggle` |
| 2.3 Style with design tokens | Done | Uses `--grid-xs`, `--grid-sm`, `--color-grey-*` |
| 2.4 Wire window controls | Done | Buttons call `window.electronWindow`; hidden in browser |
| 3.1 Integrate TitleBar in App.jsx | Done | TitleBar at top, flex layout |
| 3.2 Title prop/context | Done | `title` prop supported; App passes "Parking Lot — Frontend" |
| 3.3 README + implementation doc | Done | README has custom title bar section; impl doc updated |

**Done:** All.  
**In progress:** None.  
**Blocked:** None.  
**Newly discovered:** None.

## Current state summary
**State:** Implementation complete. Frameless window, preload, IPC, and TitleBar are in place. Window controls work in Electron; controls hidden in browser. Menu button with expand indicator; `onMenuToggle` ready for follow-up menu panel feature. **Scope/timeline:** ~1 day estimate validated.

---

## Resources Needed
**What do we need to succeed?**

- Electron and React setup (already in place).
- [Frontend design system](../design/frontend-design-system.md) and `frontend/src/design-tokens.css`.
- [Design doc](../design/feature-customized-electron-title-bar.md) with TitleBar API and wireframe reference.
- Windows and macOS (or Linux) for manual verification of window controls.
