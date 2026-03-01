---
phase: requirements
title: Customized Electron Title Bar
description: Replace the native OS title bar with a custom-drawn title bar that matches the app design system and provides a consistent look across platforms.
---

# Requirements: Customized Electron Title Bar

## Problem Statement
**What problem are we solving?**

- The current Electron app uses the native OS title bar (default system window chrome), which looks different on Windows, macOS, and Linux, and does not align with the project's [frontend design system](../design/frontend-design-system.md).
- Kiosk, Admin, and Guidance UIs should present a unified, branded experience. The native title bar breaks visual consistency and may not accommodate app-specific controls or branding.
- Users expect a polished desktop app that looks intentional across platforms; the stock title bar feels generic and dated.

**Who is affected?** Frontend developers, end users of the Admin and kiosk UIs, and anyone evaluating the app's visual quality.

**Current situation:** Electron's `BrowserWindow` uses default options (no `frame: false`); the window displays the OS-native title bar with minimize, maximize, and close buttons.

## Goals & Objectives
**What do we want to achieve?**

- **Primary:** Replace the native title bar with a custom title bar that uses the [frontend design system](../design/frontend-design-system.md) (typography, colors, spacing) and provides standard window controls (minimize, maximize/restore, close) that work correctly on Windows, macOS, and Linux. **Window control buttons must strictly follow the frontend design guideline:** use Phosphor icons only, design tokens for colors and spacing, and CSS variables (no hardcoded hex values).
- **Secondary:** Support window dragging via the custom title bar region; ensure the title text reflects the app/page context (e.g. "Parking Lot — Admin"); include a **business logo that doubles as a menu button** with an expand indicator.
- **Non-goals (out of scope):** Multiple window types with different title bar layouts, or platform-specific title bar behavior beyond standard controls. We aim for one consistent design across platforms. **Menu content/panel:** The title bar provides the trigger and expand indicator only; the actual menu content (sidebar or dropdown) is a **follow-up feature**. This feature implements the button, indicator, and `onMenuToggle` callback so a future feature can wire in the menu panel.

## User Stories & Use Cases
**How will users interact with the solution?**

- As a **frontend developer**, I want **a custom title bar component** that I can place at the top of the app so that the window chrome matches our design system.
- As a **frontend developer**, I want **window controls (minimize, maximize, close)** that work correctly on my OS and follow the frontend design system (Phosphor icons, design tokens, CSS variables) so that the title bar is visually consistent with the rest of the app.
- As an **end user**, I want to **click the business logo** to toggle the app menu (sidebar or dropdown) so that I can access navigation and settings.
- As an **end user**, I want **a visual indicator (> or <)** next to the logo that shows whether the menu is expanded or collapsed.
- As an **end user**, I want to **drag the window by the title bar area** so that I can reposition the window normally.
- As an **end user**, I want the **title bar to show relevant app/page title** in the center so that I know which screen or mode I'm in.

**Edge cases:** Maximized state on Windows vs macOS (traffic lights vs right-side buttons); high-DPI displays; RTL locales (low priority for initial scope). When the menu is expanded (future feature): behavior on window drag, maximize, or minimize is TBD by the menu feature; title bar only manages the indicator state.

## Success Criteria
**How will we know when we're done?**

- Main process creates a frameless `BrowserWindow` (`frame: false`, `titleBarStyle` as needed on macOS).
- Renderer displays a custom title bar at the top using design tokens (Public Sans/Barlow, colors, spacing).
- **Left:** Business logo that doubles as menu button; shows hamburger icon + expand indicator (`>` when menu collapsed, `<` when expanded); clicking toggles menu.
- **Center:** Application title text, configurable (e.g. from React context or props), defaults to app name.
- **Right:** Window controls (minimize, maximize/restore, close) work on Windows, macOS, and Linux. Buttons use **Phosphor icons** (`Minus`, `Square`, `ArrowsIn` restore, `X`), **design tokens** for colors (`--color-grey-*`), spacing (`--grid-xs`, `--grid-sm`), and typography (`--font-primary`). No hardcoded hex or pixel values.
- Window is draggable by the title bar region (not by control buttons or menu button).
- No regressions: existing functionality (API connectivity, health check, etc.) still works.
- **Performance:** No explicit benchmarks; app startup and title bar render should remain fast. N/A for heavy workloads in this feature.

## Constraints & Assumptions
**What limitations do we need to work within?**

- **Technical:** Electron main process must handle window operations (minimize, maximize, close) via IPC; renderer cannot call these directly without a preload script exposing safe APIs. `contextIsolation: true` and `nodeIntegration: false` remain in place.
- **Platforms:** Windows 10+, macOS 10.13+, and common Linux desktops (tested on Ubuntu/Windows at minimum).
- **Business/Time:** No fixed deadline; planning doc estimates ~1 day. No external dependencies.
- **Assumptions:** One primary window for now; future kiosk/guidance windows may reuse the same title bar component. Design system tokens are already defined in `frontend/src/design-tokens.css`. Phosphor icons (`@phosphor-icons/react`) are available per the design system.
- **Logo asset:** Logo is provided via a prop or config (e.g. `logo` image path or component). If absent, use a placeholder (hamburger icon only or generic icon). Recommended size: fits within title bar height (~32–40px). Asset lives in `frontend/src/assets/` or equivalent.

## Questions & Open Items
**What do we still need to clarify?**

- ~~Preferred approach~~ → **Resolved:** Frameless window + custom HTML/CSS title bar (standard Electron pattern).
- ~~macOS traffic lights~~ → **Resolved:** Use unified right-side window controls for all platforms (consistency with wireframe).
- **Open:** Safe area / notches: low priority for desktop; can defer if not applicable.
