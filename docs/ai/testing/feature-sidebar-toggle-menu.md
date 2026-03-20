---
phase: testing
title: Testing Strategy — Sidebar Toggle Menu
description: Testing approach and cases for the admin sidebar navigation and toggle
---

# Testing Strategy — Sidebar Toggle Menu

## Test Coverage Goals
**What level of testing do we aim for?**

- Unit test coverage target: 100% of new/changed components related to the sidebar (`SidebarNavigation`, `SidebarNavItem`, `UsageIndicator`, related hooks).
- Integration tests: Core navigation flows (toggle behavior, active item highlighting, basic routing).
- End-to-end tests: Key user journeys for switching between admin sections using the sidebar.
- All tests should align with the requirements and design docs for this feature.

## Unit Tests
**What individual components need testing?**

### `SidebarNavigation`
- [x] Test case 1: Renders all nine navigation items with correct labels and icons in expanded mode.
- [x] Test case 2: Renders icons only (no labels) in minimalized mode and preserves item order.
- [x] Additional coverage: `Toggle Menu` button calls `onToggle` and switches CSS classes/layout based on `isExpanded`.

### `SidebarNavItem`
- [ ] Test case 1: Applies active styles when `active` is true and normal styles otherwise.
- [ ] Test case 2: Invokes click handler with the correct `id` or `route` when clicked.
- [ ] Additional coverage: Renders tooltip or accessible label correctly in minimalized mode.

### `UsageIndicator`
- [ ] Test case 1: Computes and displays correct percentage for given `currentUsage` and `maxCapacity`.
- [ ] Test case 2: Handles loading and error states by rendering non-blocking fallback UI.
- [ ] Additional coverage: Clamps percentage correctly when usage exceeds `maxCapacity`.

## Integration Tests
**How do we test component interactions?**

- [x] Integration scenario 1: `AdminLayout` + `SidebarNavigation` — toggling `isExpanded` updates sidebar layout without impacting routed content.
- [ ] Integration scenario 2: Clicking each nav item triggers the correct route change and updates the active state in the sidebar.
- [ ] API endpoint tests (if wired): `useLotUsage` fetches lot usage data and passes it to `UsageIndicator`, which updates correctly.
- [ ] Integration scenario 3 (failure mode): Lot usage API failure results in a graceful fallback in `UsageIndicator` while navigation remains functional.

## End-to-End Tests
**What user flows need validation?**

- [ ] User flow 1: Launch admin app → see sidebar in default state (expanded or minimalized) → click through all nine items and verify route/page stub changes.
- [ ] User flow 2: Toggle sidebar from expanded to minimalized and back again; verify layout, active item highlighting, and usage indicator all behave correctly in both modes.
- [ ] Critical path testing: Ensure sidebar remains usable while lot usage data is loading or temporarily unavailable.
- [ ] Regression of adjacent features: Verify existing UI primitives (buttons, title bar, other pages) still behave as expected after sidebar integration.

## Test Data
**What data do we use for testing?**

- Unit-level fixtures for `UsageIndicator`:
  - Small, typical, and large `currentUsage`/`maxCapacity` pairs (e.g., `50/100`, `0/200`, `200/200`, `250/200`).
- Mock data for `useLotUsage`:
  - Successful response with realistic usage.
  - Loading state.
  - Error state (e.g., network failure).
- For integration/E2E tests, use a known lot with a fixed capacity to make assertions deterministic.

## Test Reporting & Coverage
**How do we verify and communicate test results?**

- Use existing test commands (e.g., `npm run test -- --coverage` or project-standard scripts) to generate coverage reports.
- Ensure new sidebar-related files meet or exceed the project’s coverage threshold, aiming for 100%.
- Document any intentional coverage gaps (if any) and rationale in this file.
- Capture screenshots or recordings of the sidebar in expanded/minimalized modes for manual visual verification.

## Manual Testing
**What requires human validation?**

- UI/UX testing checklist:
  - Visual comparison of expanded/minimalized sidebar against `sidebar_ref.png` and `sidebar_minimalized_ref.png`.
  - Alignment, spacing, and typography adherence to design tokens.
  - Smoothness and clarity of the expand/collapse transition.
  - Legibility and placement of the circular usage indicator text and arc.
- Browser/device compatibility:
  - Primary focus on desktop Electron shell; optionally verify behavior in browser dev mode at common desktop resolutions.
- Smoke tests after deployment:
  - Launch app, navigate through all sidebar items, toggle menu states, and confirm no crashes or major visual defects.

## Performance Testing
**How do we validate performance?**

- Light manual checks:
  - Confirm that toggling and navigation feel instant (no noticeable lag).
  - Verify that repeated toggling does not cause layout jitter or excessive re-renders (can be inspected via React DevTools if desired).
- Optional:
  - Use existing performance profiling tools if the sidebar appears to impact load or render times.

## Bug Tracking
**How do we manage issues?**

- Log sidebar-related bugs under a dedicated label (e.g., `feature:sidebar-toggle-menu`).
- Classify severity:
  - High: Navigation broken, toggle not working, or sidebar not rendered.
  - Medium: Visual mismatches, incorrect active item, or incorrect usage display.
  - Low: Minor spacing/alignment issues that do not block use.
- Ensure regression tests are added for any fixed bugs, especially around toggle behavior and lot usage display.

