---
phase: requirements
title: Button Components
description: Reusable, accessible button primitives for Admin, Kiosk, and Dashboard UIs
feature: button-components

# Requirements & Problem Understanding — Button Components

## Problem Statement

**What problem are we solving?**

- The frontend lacks a shared, design-system–aligned button component. Current UIs use ad-hoc `<button>` elements with inconsistent styling (e.g., TitleBar, App.jsx), leading to visual fragmentation and duplicated CSS.
- **Current workaround:** Developers style buttons per screen (inline styles, scattered classes, or custom CSS per component).
- Developers need a single source of truth for buttons that supports multiple colors, states, icon placement, and sizes.
- **Who is affected:** Frontend developers integrating buttons into Admin, Kiosk, and Dashboard surfaces; end users who experience inconsistent UI behavior and appearance.

## Goals & Objectives

**What do we want to achieve?**

- **Primary goals**
  - Implement a reusable `Button` component that matches the reference design (COLOR, STATES, ICON, SIZE).
  - Use the existing design system: Phosphor icons, typography (Public Sans/Barlow), grid tokens, and color tokens.
  - Ensure buttons are accessible (ARIA, keyboard, focus states).
- **Secondary goals**
  - Provide TypeScript-ready or well-documented props for future adoption.
- **Non-goals**
  - Outlined/ghost variant styling (future enhancement).
  - Loading/spinner state (future enhancement).

## User Stories & Use Cases

**How will users interact with the solution?**

- **As a frontend developer**, I want to render a primary green button so that actions stand out consistently across screens.
- **As a frontend developer**, I want to add a start or end icon (e.g., Phosphor) so that buttons convey intent (e.g., plus for add, trash for delete).
- **As a frontend developer**, I want to use different colors (Primary, Info, Success, Warning, Error, Black, White, Inherit) so that I can match semantic meaning (success = green, error = red).
- **As a frontend developer**, I want to choose button size (X-large, Large, Medium, Small) so that hierarchy and layout work for different contexts (kiosk vs admin).
- **As an end user**, I want clear hover and disabled feedback so that I know when a button is interactive.
- **Edge cases**: `disabled` suppresses `onClick`; icon-only buttons (text empty) should still be accessible; `type="submit"` vs `type="button"` support.

## Success Criteria

**How will we know when we're done?**

- All eight color variants render correctly with design-token colors.
- Enabled, hover, and disabled states behave as in the reference (enabled = full color; hover = darker shade; disabled = grey background + grey text).
- Start icon and end icon options work with Phosphor icons.
- Four sizes (X-large, Large, Medium, Small) are available and visually distinct.
- Component is documented and used in at least one existing screen (e.g., App or TitleBar) as a proof of integration.
- Buttons pass basic accessibility (keyboard focus, aria labels for icon-only).
- Button text/icon meets minimum 4.5:1 contrast ratio against background (WCAG).

## Constraints & Assumptions

**What limitations do we need to work within?**

- Must use `@phosphor-icons/react` only (per design system).
- Must use design tokens from `frontend/src/design-tokens.css` (no hardcoded hex).
- Assumption: `Inherit` color maps to parent’s color (or a neutral default—to be decided in design); Black = `--color-grey-900`; White = `--color-grey-100` with dark text and border.
- Assumption: Existing grey tokens suffice for disabled state (e.g., `--color-grey-300` bg, `--color-grey-500` text).
- Kiosk touch targets: Small size may be &lt;44px; kiosk screens should default to medium or larger for touch usability.

## Questions & Open Items

**What do we still need to clarify?**

- Exact pixel values for X-large, Large, Medium, Small (reference provides visual; can derive from grid tokens).
- Whether `Inherit` should literally inherit or use a default (e.g., grey-800).
- Full-width vs auto-width behavior (default: auto-width; full-width only if explicitly supported).
- Should we add an active (pressed) state for immediate click feedback?
- Should we respect prefers-reduced-motion for hover transitions?

