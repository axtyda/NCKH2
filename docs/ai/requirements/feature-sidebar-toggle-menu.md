---

## phase: requirements
title: Requirements & Problem Understanding — Sidebar Toggle Menu
description: Clarify the requirements for the admin sidebar navigation with toggle behavior

# Requirements & Problem Understanding — Sidebar Toggle Menu

## Problem Statement

**What problem are we solving?**

- The current admin shell lacks a production-ready sidebar navigation that matches the design system and reference layouts.
- Admin users need a consistent way to navigate between core parking-lot management surfaces (Dashboard, Zones & layout, Devices, Users, Membership, Rate/pricing, Settings, Audit log, Session/Operations).
- Without a dedicated sidebar, navigation will sprawl into ad-hoc buttons on each page, making it harder to learn, harder to extend, and visually inconsistent with the provided sidebar references.

## Goals & Objectives

**What do we want to achieve?**

- **Primary goals**
  - Provide a left-hand sidebar navigation that matches `sidebar_ref.png` when expanded and `sidebar_minimalized_ref.png` when collapsed.
  - Implement a clear toggle behavior from a top-level `Toggle Menu` button that controls expanded vs minimalized states.
  - Make all nine target sections first-class navigation items:
    1. Dashboard
    2. Zones & layout
    3. Devices
    4. Users
    5. Membership
    6. Rate/pricing
    7. Settings
    8. Audit log
    9. Session/Operations
  - Surface a visual progress indicator (red circular progress) for `current_usage / max_capacity` of the currently selected parking lot, aligned with the wireframe numbering.
- **Secondary goals**
  - Ensure the sidebar is responsive to different window sizes within the Electron shell while respecting the grid/tokens.
  - Make the component reusable for future admin contexts (e.g., different tenant/lots) by passing configuration via props.
- **Accessibility goals**
  - Sidebar (and all items) must be fully navigable via keyboard (Tab/Shift+Tab, Enter/Space to activate items, and keyboard access to the `Toggle Menu` button).
  - Apply appropriate ARIA roles and attributes for navigation (`role="navigation"`, `aria-current` on active items) and for the circular progress indicator (`role="img"` or `role="status"` with descriptive labels).
  - Visible focus states must be clearly legible in both expanded and minimalized modes while adhering to the design system.
- **Non-goals (out of scope)**
  - Implementing the full content of each target page (Dashboard, Zones & layout, etc.) beyond stub navigation destinations.
  - Implementing advanced permissions/role-based visibility rules for items (all items are visible for now).
  - Handling multi-tenant or multi-lot switching beyond reading the current lot’s usage/capacity from a single source of truth.

## User Stories & Use Cases

**How will users interact with the solution?**

- As an **admin user**, I want a persistent sidebar so that I can quickly switch between the main management sections without losing context.
- As an **operations staff member**, I want to see the current lot usage vs capacity in the sidebar so that I can monitor occupancy at a glance from any admin page.
- As an **admin user**, I want to collapse the sidebar into a minimalized variant so that I can maximize working space while still having recognizable icons for navigation.
- As an **admin user**, I want the `Toggle Menu` control to consistently expand/collapse the sidebar so that I never have to hunt for different controls per page.
- As a **future designer/developer**, I want the sidebar structure and tokens to follow the existing design system so that new features can extend the navigation without redesigning core shell components.

Key workflows and scenarios:

- Normal navigation:
  - Launch the admin shell.
  - Sidebar appears **expanded by default on first launch**.
  - On subsequent launches in the same environment/profile, sidebar restores the **last-used expanded/minimalized state** (persisted locally, e.g., in localStorage or equivalent).
  - Click on items 1–9 to navigate; the active item is visually highlighted.
- Toggle interaction:
  - Click `Toggle Menu` → expanded sidebar animates/collapses into minimalized version (matching `sidebar_minimalized_ref.png`).
  - Click again → minimalized sidebar expands back to full-width version (matching `sidebar_ref.png`).
- Capacity monitoring:
  - Sidebar shows a circular red progress indicator (as in `sidebar_wireframe.png`) representing `current_usage / max_capacity` for the lot.
  - The indicator displays **both** percentage (rounded to the nearest whole number, e.g., `68%`) and raw values (`current_usage / max_capacity`, e.g., `123 / 200`) in or around the circle, following the visual reference.
  - When usage changes, the progress indicator updates reactively.
  - If `current_usage > max_capacity`, the indicator caps the visual arc at `100%` but switches to a **warning state** (e.g., different color or badge) to signal over-capacity, while still showing the true numeric values.

Edge cases to consider:

- Very narrow window widths where even the minimalized sidebar might approach minimum width.
- No current lot/usage data available (fallback state for the progress indicator).
- Large numbers for usage/capacity (ensure label/percentage rendering stays legible).

## Success Criteria

**How will we know when we're done?**

- The admin shell shows a left-hand sidebar component that visually matches the provided PNG references for both expanded and minimalized states.
- The `Toggle Menu` button reliably switches between expanded and minimalized layouts with no layout glitches.
- All nine navigation items exist, have labels that match the spec, and can be wired to route stubs/pages.
- The active navigation item is clearly distinguished in both expanded and minimalized modes.
- A red circular progress indicator is visible in the sidebar and correctly reflects configured `current_usage / max_capacity` values (with loading/empty/error fallbacks).
- The implementation passes design review against:
  - `frontend` design tokens (`design-tokens.css`)
  - Typography and spacing grid rules
  - Phosphor icon usage only

## Constraints & Assumptions

**What limitations do we need to work within?**

- **Technical constraints**
  - Must use the existing frontend stack: React 18, Vite, MUI theme layer, Phosphor icons, design tokens.
  - Sidebar should be implemented as a reusable React component under the existing layout/components structure.
  - Must not introduce additional icon libraries; all icons must come from `@phosphor-icons/react`.
- **Business constraints**
  - Focus is on a single parking lot context for now (one `current_usage / max_capacity` pair).
  - Navigation structure (order and naming of the 9 items) is fixed by product/design for this iteration.
- **Time/budget constraints**
  - Aim for a single iteration to get to implementation-readiness (requirements, design, planning) before coding.
- **Assumptions**
  - There is (or will be) a backend API or local context providing `current_usage` and `max_capacity`; this feature only needs a clear contract for consumption.
  - Admin users will mostly run this in the Electron desktop shell at common desktop resolutions (no mobile support required in this iteration).

## Questions & Open Items

**What do we still need to clarify?**

- Are there any role-based rules that will eventually hide or disable specific items (e.g., `Membership`, `Audit log`) for non-admin roles?
- Should navigation changes be animated beyond a simple, lightweight expand/collapse transition (e.g., additional motion when switching active items), and if so, what motion guidelines apply?

Items requiring stakeholder input:

- Final copy for navigation labels (e.g., `Rate/pricing` vs `Rates & pricing`) and capitalization rules.
- Exact text placement around/inside the circular indicator (layout of percentage vs `current_usage / max_capacity`) within the visual design.

Research needed:

- Confirm existing or planned API contract for lot usage/capacity and where it should be wired into the React tree.

