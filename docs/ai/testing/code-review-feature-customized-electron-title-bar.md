# Pre-push code review: Customized Electron Title Bar

**Branch/scope:** Feature implementation (custom title bar + frontend setup).  
**Design reference:** `docs/ai/design/feature-customized-electron-title-bar.md`, `docs/ai/requirements/feature-customized-electron-title-bar.md`.  
**Reviewed:** Unstaged + untracked changes (frontend/, docs/ai/* for this feature).

---

## 1. Context

- **Modified (staged/unstaged):** `.ai-devkit.json`, `AGENTS.md`, `README.md`, `docs/ai/design/README.md`.
- **Untracked (feature):** Entire `frontend/`; `docs/ai/design|implementation|planning|requirements|testing/*feature-customized-electron-title-bar*`, `*feature-frontend-setup*`, `frontend-design-system.md`, `api-handoff.md`.
- **Relevant design:** Custom title bar (frameless window, preload IPC, TitleBar component, design tokens, Phosphor icons). Requirements: draggable bar, window controls, menu button + expand indicator, no regressions.
- **Tests run:** None (no test runner or test files present in `frontend/`).

---

## 2. Design alignment (summary)

- **Architecture:** Frameless `BrowserWindow`, preload exposes `electronWindow`, renderer uses IPC for window actions. Matches design.
- **Critical constraints:** Preload must not expose `require`/`process`/`electron`; only safe window APIs. Design tokens and Phosphor-only icons required. Draggable region with `no-drag` on controls.

---

## 3. File-by-file review

### `frontend/electron/main.js`

| Check | Status | Notes |
|-------|--------|--------|
| Design alignment | OK | `frame: false`, preload path, IPC handlers for minimize/maximize/unmaximize/close/isMaximized. |
| Logic / edge cases | **Important** | `mainWindow.on('maximize'|'unmaximize')` call `webContents.send()` with no guard. If the window is destroyed (e.g. closing while maximized), `webContents.send` can throw "Object has been destroyed". |
| Security | OK | No user input; only window control handlers. |
| Error handling | **Important** | Add guard before send: `if (!mainWindow.isDestroyed()) mainWindow.webContents.send(...)`. |

### `frontend/electron/preload.js`

| Check | Status | Notes |
|-------|--------|--------|
| Design alignment | **Nice-to-have** | Design lists six methods; implementation adds `onMaximizeChange(callback)`. Intent (sync maximize state) matches; doc should list it. |
| Logic | OK | Listener cleanup returned; optional chaining in renderer handles missing API. |
| Security | OK | Only exposes the same `electronWindow` surface; no `require`/`process`/`electron`. |

### `frontend/src/components/layout/TitleBar.jsx`

| Check | Status | Notes |
|-------|--------|--------|
| Design alignment | **Important** | Design doc specifies icons: `Square` (maximize), `ArrowsIn` (restore). Code uses `CornersOut`/`CornersIn`. Implementation is intentional (user request); design doc should be updated to reflect current icons. |
| Requirements | OK | Title, logo, menu button, expand indicator, window controls; design tokens; `aria-label`/`aria-expanded`; graceful fallback when `electronWindow` is undefined. |
| Logic | OK | `onMaximizeChange` cleanup used in useEffect return; `handleMaximize` still toggles local state so UI updates immediately on click. |
| Redundancy | OK | No redundant state; placeholder button is non-interactive. |

### `frontend/src/components/layout/TitleBar.css`

| Check | Status | Notes |
|-------|--------|--------|
| Design tokens | OK | Uses `var(--color-primary-main)`, `var(--color-error-main)`. |
| A11y | OK | `:focus-visible`, `prefers-reduced-motion`. |

### `frontend/src/App.jsx`

| Check | Status | Notes |
|-------|--------|--------|
| Design alignment | OK | TitleBar at top, flex layout, `title` prop passed. |
| Regressions | OK | Health check, API URL, design tokens unchanged. |
| Logic | OK | No issues. |

### `frontend/src/design-tokens.css`

| Check | Status | Notes |
|-------|--------|--------|
| Design system | OK | `--icon-size-sm`, `--icon-size-md` added; rest unchanged. **Nice-to-have:** `docs/ai/design/frontend-design-system.md` does not mention icon-size tokens; consider adding a short note. |

---

## 4. Cross-cutting

- **Naming:** Consistent (`electronWindow`, `window:minimize`, etc.).
- **Docs:** Implementation doc still says "Only the six window control methods" and lists Square/ArrowsIn; should mention `onMaximizeChange` and CornersOut/CornersIn.
- **Tests:** `docs/ai/testing/feature-customized-electron-title-bar.md` defines unit/integration/manual cases; **no unit or integration tests exist** in `frontend/` (no `*.test.*` / `*.spec.*`). Manual testing only.
- **Config/migrations:** None required.

---

## 5. Summary of findings

| Severity | File | Issue | Recommendation | Design ref |
|----------|------|--------|------------------|------------|
| **Important** | `frontend/electron/main.js` | ~~`webContents.send` may run after window destroyed~~ | **Fixed:** Guard `if (!mainWindow.isDestroyed())` added in both listeners. | Reliability |
| **Important** | `docs/ai/design/feature-customized-electron-title-bar.md` | ~~Icons still say Square/ArrowsIn~~ | **Fixed:** Updated to CornersOut (maximize), CornersIn (restore). | Design § TitleBar UI / Window control |
| **Important** | Testing | No automated tests | Add at least one unit test for TitleBar (e.g. render without crash when `electronWindow` is undefined) or document “manual only” in testing doc | `docs/ai/testing/feature-customized-electron-title-bar.md` |
| **Nice-to-have** | `docs/ai/implementation/feature-customized-electron-title-bar.md` | Preload API list and icons outdated | Add `onMaximizeChange` to API list; note CornersOut/CornersIn for maximize/restore | Implementation § Preload API |
| **Nice-to-have** | `docs/ai/design/frontend-design-system.md` | No icon-size tokens | Add `--icon-size-sm`, `--icon-size-md` to token list if design system owns them | Design system |

**Blocking:** None.  
**Done this review:** main process guard applied; design doc icons updated. Remaining: optional implementation doc update, optional design-system icon tokens, and tests (manual or automated).
