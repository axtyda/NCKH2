---
phase: testing
title: Testing — Customized Electron Title Bar
description: Testing strategy for the custom Electron title bar and window controls.
---

# Testing: Customized Electron Title Bar

## Test Coverage Goals
**What level of testing do we aim for?**

- **Unit:** TitleBar component renders without crashing; gracefully degrades when `window.electronWindow` is undefined.
- **Integration:** In Electron, buttons invoke IPC and window responds (minimize, maximize, close).
- **Manual:** Window dragging works; title displays correctly; layout matches design system on Windows and macOS.

## Unit Tests
**What individual components need testing?**

### TitleBar component
- [ ] Renders left (logo + menu button with `>`/`<` indicator), center (title), right (three window control buttons).
- [ ] Menu button toggles indicator between `>` and `<` on click.
- [ ] Does not throw when `window.electronWindow` is undefined; window control buttons are disabled or hidden.
- [ ] When `electronWindow` exists, button clicks call the corresponding methods (mock `window.electronWindow`).

## Integration Tests
**How do we test component interactions?**

- [ ] **Electron boot:** App starts with frameless window; title bar is visible and styled.
- [ ] **IPC:** With a simple test script or Spectron/Playwright, verify that invoking `window.electronWindow.close()` closes the window (or similar for minimize).

## End-to-End Tests
**What user flows need validation?**

- [ ] **Manual:** Run app, drag window by title bar; click logo+menu button and verify `>` changes to `<`; click window controls (minimize, maximize, close) and verify each action works.
- [ ] **Manual:** Verify title bar layout matches wireframe (left: logo+menu, center: title, right: controls) and design tokens.

## Manual Testing
**What requires human validation?**

- [ ] Window is draggable by title bar region; buttons do not initiate drag.
- [ ] Minimize reduces window to taskbar/dock; maximize fills screen; close exits app.
- [ ] Title bar uses Public Sans and correct colors from design system.
- [ ] No console errors when running under Electron.

## Bug Tracking
**How do we manage issues?**

- Use existing project issue process. Document any platform-specific quirks (e.g. macOS fullscreen vs maximize) in the implementation doc.
