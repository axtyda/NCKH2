---
phase: design
title: System Design & Architecture — Sidebar Toggle Menu
description: Technical design for the admin sidebar navigation and toggle behavior
---

# System Design & Architecture — Sidebar Toggle Menu

## Architecture Overview
**What is the high-level system structure?**

```mermaid
graph TD
  App[src/App.jsx] --> Layout[AdminLayout]
  Layout --> Sidebar[SidebarNavigation]
  Layout --> Content[RouteOutlet / Page]

  Sidebar --> ToggleMenu[Toggle Menu Button]
  Sidebar --> NavItems[Nav item list (1–9)]
  Sidebar --> UsageIndicator[Lot usage progress]

  UsageIndicator --> LotUsageContext[(LotUsageContext)]
  LotUsageContext --> BackendAPI[(Backend API current_usage/max_capacity)]
```

- **Key components and responsibilities**
  - `AdminLayout` (new or existing layout component):
    - Hosts the `SidebarNavigation` on the left and main content on the right.
    - Receives current route info to highlight active nav item.
  - `SidebarNavigation`:
    - Renders the sidebar shell in either **expanded** or **minimalized** mode.
    - Provides the `Toggle Menu` control that switches between modes.
    - Renders the nine navigation targets with icons and labels (labels hidden in minimalized mode).
    - Hosts the circular red `UsageIndicator` for lot capacity.
  - `UsageIndicator`:
    - Visualizes `current_usage / max_capacity` as a circular progress bar.
    - Displays numeric/percentage info according to final UX decisions.
  - `LotUsageContext` or hook (`useLotUsage`):
    - Encapsulates retrieval and subscription of lot usage data from backend or mock.

- **Technology stack choices and rationale**
  - **React + Vite + MUI theme**: Already used by the `frontend` shell; sidebar is a React component within this stack.
  - **Phosphor icons**: All nav icons and the `Toggle Menu` icon use `@phosphor-icons/react` to comply with the design system rules.
  - **Design tokens** (`design-tokens.css`) + existing `theme.js`:
    - Sidebar dimensions, spacing, and colors are derived from tokens instead of hard-coded values, aligning with `sidebar_ref.png` and `sidebar_minimalized_ref.png`.

## Data Models
**What data do we need to manage?**

- **Navigation item model**
  - `id`: stable identifier (`"dashboard"`, `"zones-layout"`, `"devices"`, `"users"`, `"membership"`, `"rate-pricing"`, `"settings"`, `"audit-log"`, `"session-operations"`).
  - `label`: display name (e.g., `"Dashboard"`).
  - `icon`: Phosphor icon component reference.
  - `route`: path or route key for navigation (e.g., `"/admin/dashboard"`).
  - Optional: `badge` or `status` (future extension).

- **Sidebar UI state**
  - `isExpanded: boolean` — controls whether the sidebar is in expanded (`sidebar_ref`) or minimalized (`sidebar_minimalized_ref`) mode.
  - May be persisted (e.g., localStorage) but initially can live in layout-level React state.

- **Lot usage data**
  - `currentUsage: number`
  - `maxCapacity: number`
  - Derived:
    - `usagePercent: number` computed as `currentUsage / maxCapacity * 100`, clamped 0–100.
  - Error/empty state flags:
    - `isLoading: boolean`
    - `error?: string`

- **Data flow between components**
  - `AdminLayout` provides `isExpanded` and navigation metadata to `SidebarNavigation`.
  - `SidebarNavigation` consumes `LotUsageContext` or `useLotUsage` to render the `UsageIndicator`.
  - Route state (from React Router or custom routing) flows into `SidebarNavigation` to determine which item is active.

## API Design
**How do components communicate?**

- **Component interfaces**
  - `SidebarNavigation` props (conceptual):
    - `items: NavItem[]`
    - `activeItemId: string`
    - `isExpanded: boolean`
    - `onToggle(): void` — called when the `Toggle Menu` button is clicked.
    - Optional: `onNavigate(itemId: string): void` if routing is delegated to parent.
  - `UsageIndicator` props:
    - `currentUsage: number | null`
    - `maxCapacity: number | null`
    - `isLoading: boolean`
    - `error?: string`

- **Routing integration**
  - Initial version can use:
    - React Router (if present in `frontend`) or
    - A simple local state + placeholder click handler for early iterations.
  - Navigation behavior:
    - Clicking a nav item calls `onNavigate` with its `id`, which maps to route change logic.

- **Backend API contract (conceptual)**
  - Future or existing endpoint, e.g., `GET /lots/{lotId}/usage` → `{ currentUsage: number, maxCapacity: number }`.
  - In this design phase, we only fix the **shape** needed by the sidebar; the actual endpoint is validated against backend docs later.

- **Authentication/authorization**
  - Sidebar assumes that an authenticated admin context already exists at the layout level.
  - All nine items are visible for now; finer-grained authorization can be added later by filtering items before passing them to `SidebarNavigation`.

## Component Breakdown
**What are the major building blocks?**

- **Frontend components**
  - `SidebarNavigation` (new):
    - Lives under `src/components/layout/` or a similar layout namespace.
    - Uses design tokens for width, spacing, colors.
    - Accepts `isExpanded` and items props; handles internal layout differences between expanded/minimalized states.
  - `UsageIndicator` (new):
    - Lives under `src/components/ui/` or `src/components/layout/`.
    - Renders the red circular progress per `sidebar_wireframe.png`.
  - `ToggleMenuButton` (may be a subcomponent or part of `SidebarNavigation`):
    - Uses an appropriate Phosphor icon (e.g., hamburger/chevron).
  - Route/page stubs:
    - `AdminDashboardPage`, `ZonesLayoutPage`, `DevicesPage`, etc., or their existing equivalents, wired to ensure navigation is functional.

- **Backend/services**
  - A lightweight `useLotUsage` hook or service module under `src/services/` that:
    - Fetches or mocks `currentUsage` and `maxCapacity`.
    - Provides state to `UsageIndicator`.

- **Database/storage layer**
  - Out of scope for this feature; we assume an API or context already knows how to read the current lot’s usage and capacity.

- **Third-party integrations**
  - `@phosphor-icons/react` for all sidebar and toggle icons.
  - No additional UI libraries beyond what `frontend` already uses.

## Design Decisions
**Why did we choose this approach?**

- **Dedicated layout component**:
  - Centralizes sidebar + content layout into a single `AdminLayout`, making it easy to wrap all admin routes and maintain consistency.
- **Config-driven nav items**:
  - Using a `NavItem[]` array ensures that future items can be added or reordered with minimal code changes.
- **Explicit `isExpanded` prop**:
  - Keeps the sidebar stateless in terms of layout mode, enabling parent components or global state to control expansion and persistence rules.
- **Separate `UsageIndicator` component**:
  - Encapsulates progress drawing logic (including edge cases and animations) away from navigation item layout.
- **Design tokens for styling**:
  - Ensures that sidebar spacing, padding, and typography stay aligned with the existing design system and reference assets, avoiding magic numbers.

Alternatives considered:

- Embedding nav directly into `App` instead of a layout:
  - Rejected: would make routing and future layout variance harder to manage.
- Handling lot usage entirely in the sidebar component:
  - Rejected: better to rely on `LotUsageContext`/hook to make usage data reusable beyond the sidebar (e.g., future widgets).

## Non-Functional Requirements
**How should the system perform?**

- **Performance targets**
  - Sidebar interactions (toggle, item selection) should complete and visually respond within 100ms on a typical desktop machine.
  - Lot usage updates should feel instantaneous once data is available; re-renders should be localized to the sidebar.
- **Scalability considerations**
  - Nav items are currently fixed at nine, but the design should support adding more without performance concerns.
  - Lot usage retrieval logic should avoid unnecessary polling; a simple interval or subscription pattern can be added later as part of a broader monitoring design.
- **Security requirements**
  - No sensitive data is stored in sidebar state; lot usage is non-sensitive operational data.
  - Sidebar must not leak authentication tokens or secrets into props or DOM.
- **Reliability/availability**
  - If the lot usage API fails, the sidebar and navigation must still render; the `UsageIndicator` shows a clear fallback (e.g., “N/A” or grayed-out circle).

