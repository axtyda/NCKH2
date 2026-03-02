---
phase: requirements
title: Radio Component
description: Universal, reusable radio button component for single-choice selections
feature: radio-component
---

# Requirements & Problem Understanding — Radio Component

## Problem Statement

**What problem are we solving?**

- The frontend lacks a shared, design-system–aligned radio button component. Single-choice forms and selection UIs currently rely on native `<input type="radio">` or ad-hoc implementations with inconsistent styling, spacing, and behavior.
- **Current workaround:** Developers style radio buttons per screen or use browser defaults, which do not match the design system or the provided radio reference (`frontend/src/assets/radio_ref.png`).
- **Who is affected:** Frontend developers building forms and single-choice UIs; end users who experience inconsistent radio appearance and behavior across screens.

## Goals & Objectives

**What do we want to achieve?**

- **Primary goals**
  - Implement a reusable `Radio` component matching the reference design (`frontend/src/assets/radio_ref.png`).
  - Support DEFAULT (unchecked/checked), COLOR (Default, Primary, Secondary, Info, Success, Warning, Error), STATES (default/primary, hovered, disabled), and SIZE (small, medium).
  - Ensure the component works naturally in radio groups via a shared `name` and `value`, supporting both controlled and uncontrolled usage.
  - Use the existing design system: Phosphor icons only (for any inner dot if needed), typography (Public Sans/Barlow for labels), grid tokens, and color tokens defined in `frontend/src/design-tokens.css`.
  - Ensure radios are accessible (ARIA roles/attributes, keyboard navigation with arrow keys and Space, clear focus states).
- **Secondary goals**
  - Provide a straightforward pattern for composing radio groups (e.g., mapping over options, sharing `name` and `onChange`), without requiring a dedicated `RadioGroup` component in v1.
  - Keep the API closely aligned with the existing Checkbox component where it makes sense (props like `color`, `size`, `disabled`, `label`, `onChange`).
- **Non-goals**
  - Building a full `RadioGroup`/`Fieldset` abstraction with validation messages and legends (can be a follow-up feature).
  - Multi-select behavior (out of scope; radios are single-selection by definition).
  - Async loading, skeleton states, or form-level validation logic.

## User Stories & Use Cases

**How will users interact with the solution?**

- **As a frontend developer**, I want a universal radio component so that I can render single-choice inputs consistently across Admin, Kiosk, and Dashboard UIs.
- **As a frontend developer**, I want to choose semantic color variants (Default, Primary, Secondary, Info, Success, Warning, Error) so that the checked state communicates meaning (e.g., success or error) consistent with the design system.
- **As a frontend developer**, I want small and medium radio sizes so that I can match layout density (compact tables vs. spacious forms) without redefining styles.
- **As a frontend developer**, I want clear hover and disabled feedback so that users understand which options are interactive or unavailable.
- **As a frontend developer**, I want radios to integrate with HTML forms via `name` and `value` so that form submission reflects the selected option.
- **As an end user**, I want radio buttons that clearly show which option is selected within a group and respond to both mouse/touch and keyboard input.
- **As an end user**, I want disabled options to be visibly distinct (faded) and non-interactive.
- **Edge cases to consider**
  - Multiple radio groups on the same page using different `name` values.
  - Controlled versus uncontrolled radios (using `checked` vs `defaultChecked`).
  - Ensuring label clicks toggle the associated radio.
  - Keyboard navigation through a group (Up/Down or Left/Right arrows) updates the selection and keeps focus within the group.

## Success Criteria

**How will we know when we're done?**

- Unchecked and checked radio states visually match the reference (outer ring with empty center when unchecked; filled inner dot when checked, using design tokens).
- COLOR variants (Default, Primary, Secondary, Info, Success, Warning, Error) render with correct semantic colors in the checked state, consistent with design tokens.
- STATES: default/primary, hovered, and disabled mirror the reference:
  - Hovered shows a subtle halo/glow or background emphasis,
  - Disabled appears faded (outer ring, inner dot, and label).
- SIZE: small and medium radios are available, using consistent dimensions across the app.
- Radios behave correctly in groups: only one radio with a given `name` can be checked at a time in uncontrolled usage, and controlled usage works via React state.
- Component passes basic accessibility checks:
  - Uses `role="radio"` (or native radio input semantics),
  - Supports keyboard navigation and activation (Tab, arrow keys, Space/Enter),
  - Proper label association and focus-visible styles.
- A dedicated **Radio Demo** page (like the existing Checkbox Demo) is implemented and reachable from the main app, showing all variants (Base, Color, States, Size, Cases) for visual verification.
- Design/QA sign-off confirms that the component visually and behaviorally matches the provided reference.
- **Performance benchmarks:** N/A — component is lightweight; no explicit targets.

## Constraints & Assumptions

**What limitations do we need to work within?**

- Must use `@phosphor-icons/react` only if an icon is needed for the inner dot (or rely purely on CSS shapes); no other icon libraries.
- Must use existing design tokens from `frontend/src/design-tokens.css` for colors, borders, spacing, and typography—no hardcoded hex values.
- Assume primary green, success green, info blue, warning orange, error red, and secondary purple tokens exist, similar to the checkbox component.
- Assume we can introduce radio-specific size tokens (e.g., `--radio-size-sm`, `--radio-size-md`) if they do not already exist.
- Should respect `prefers-reduced-motion` for hover/transition effects, mirroring the checkbox behavior.
- Touch targets on kiosk-style UIs should be at least 44px; when using small radios in dense layouts, container padding may need to extend the clickable region.
- The first iteration focuses on a single `Radio` component; a dedicated `RadioGroup` abstraction may be added later if needed.
- **Time/budget constraints:** Standard sprint capacity (estimate 6–9 hours from planning doc); formal deadline TBD.

## Questions & Open Items

**What do we still need to clarify?**

- **Stakeholder input:**
  - Whether the “Default” color variant for checked state should be dark grey (like checkbox default) or reuse primary green.
  - Whether we should introduce a formal `RadioGroup` component in v1 or keep grouping as a usage pattern only.
- **Design / research:**
  - Exact pixel dimensions for small and medium radio sizes (outer ring diameter, inner dot size, spacing between icon and label) from design.
  - Whether radios will be used in horizontally scrollable cases (e.g., filter chips) that require additional layout considerations.
  - Any specific accessibility requirements beyond standard WCAG AA (e.g., minimum contrast or custom focus outlines for certain themes).

