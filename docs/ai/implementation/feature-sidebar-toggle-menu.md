---
phase: implementation
title: Implementation Guide — Sidebar Toggle Menu
description: Implementation notes for the admin sidebar navigation and toggle
---

# Implementation Guide — Sidebar Toggle Menu

## Development Setup
**How do we get started?**

- Ensure the `frontend` app runs with the usual commands (`npm install` / `npm run dev` or project-standard scripts).
- Confirm `@phosphor-icons/react` is installed and the MUI theme + `design-tokens.css` are wired as described in `knowledge-frontend.md`.
- Open the reference assets in the IDE or image viewer:
  - `sidebar_wireframe.png` for item positions and the circular usage indicator.
  - `sidebar_ref.png` for the fully expanded sidebar.
  - `sidebar_minimalized_ref.png` for the minimalized sidebar.

## Code Structure
**How is the code organized?**

- Layout:
  - `AdminLayout` (or equivalent) in `src/components/layout/` wraps admin pages with:
    - Left column: `SidebarNavigation`
    - Right column: routed content surface
- Sidebar:
  - `SidebarNavigation` in `src/components/layout/` or `src/components/navigation/`.
  - Optional subcomponents:
    - `SidebarNavItem`
    - `ToggleMenuButton`
    - `UsageIndicator`
- Services/hooks:
  - `useLotUsage` hook or `LotUsageContext` under `src/services/` or `src/contexts/` to provide `currentUsage` and `maxCapacity`.

Naming conventions:

- Use kebab-case for route segments (e.g., `/admin/dashboard`, `/admin/zones-layout`).
- Use PascalCase for React components and camelCase for props/state.

## Implementation Notes
**Key technical details to remember:**

### Core Features

- **Sidebar layout and toggle**
  - Implement `SidebarNavigation` with `isExpanded` prop:
    - Expanded: matches `sidebar_ref.png` — wider column, icon + label, full typography.
    - Minimalized: matches `sidebar_minimalized_ref.png` — narrow column, icons only, tooltips as needed.
  - The `Toggle Menu` button:
    - Lives near the top of the sidebar (per wireframe).
    - Calls `onToggle` prop to flip `isExpanded`.
    - Uses a suitable Phosphor icon (e.g., `List`, `SidebarSimple`, or chevrons).

- **Navigation items**
  - Define a `navItems` array of configuration objects and map them to `SidebarNavItem`s.
  - Each item:
    - Uses an icon from `@phosphor-icons/react`.
    - Receives `active` state based on current route.
    - Uses design tokens for padding, font size, and colors (active vs inactive).

- **Usage indicator**
  - Implement `UsageIndicator` as a self-contained component:
    - Accepts `currentUsage`, `maxCapacity`, and computed `usagePercent`.
    - Renders a circular red arc (CSS or SVG) visualizing `usagePercent` as in `sidebar_wireframe.png`.
    - Handles loading and failure states (e.g., spinner/placeholder or “N/A” label).
  - Connect `UsageIndicator` to `useLotUsage`:
    - For now, a simple mock implementation (hard-coded or local state) is acceptable, as long as the interface is clear.

### Patterns & Best Practices

- Use design tokens (`design-tokens.css`) for all colors, spacing, and typography; avoid hard-coded hex and pixel values when a token exists.
- Keep `SidebarNavigation` presentational where possible; delegate routing and state (`isExpanded`, active item) to parents or hooks.
- Use composition over inheritance for subcomponents (`SidebarNavItem`, `UsageIndicator`).
- Keep Electron-specific logic out of the sidebar; treat it as pure React UI.

## Integration Points
**How do pieces connect?**

- **Routing**
  - `AdminLayout` wraps admin routes; it passes route information (e.g., current path) into `SidebarNavigation` to compute `activeItemId`.
  - Clicking a nav item triggers a navigation action (e.g., `navigate(item.route)` with React Router).

- **Lot usage data**
  - `AdminLayout` or a top-level provider mounts `LotUsageContext` (or uses `useLotUsage`).
  - `SidebarNavigation` consumes the hook/context to render `UsageIndicator`.

- **Design system**
  - Ensure sidebar CSS classes import design tokens and follow spacing grid (24/32/40/80px).
  - Icon sizes should match existing components (e.g., `TitleBar` and existing UI primitives).

## Error Handling
**How do we handle failures?**

- For lot usage:
  - If data loading fails, log via the existing logging mechanism (or `console.error` in early iterations) and render a non-blocking fallback in `UsageIndicator`.
  - Do not block sidebar rendering on lot usage data; the nav must still be fully functional.
- For navigation:
  - If an unknown `activeItemId` is encountered (e.g., for a new route), default to no item highlighted or a safe fallback (e.g., Dashboard).

## Performance Considerations
**How do we keep it fast?**

- Keep `SidebarNavigation` props minimal and stable where possible to avoid unnecessary re-renders.
- Memoize derived values like `usagePercent` inside `UsageIndicator`.
- Avoid heavy animations; use lightweight CSS transitions for width and opacity changes during expand/collapse.

## Security Notes
**What security measures are in place?**

- Do not embed any auth tokens or secrets in sidebar props or DOM attributes.
- Assume authentication is handled at a higher layer; sidebar simply reflects what routes are available to the current user.
- If role-based item visibility is added later, enforce it via a single, well-defined filtering step rather than scattered conditional rendering.

