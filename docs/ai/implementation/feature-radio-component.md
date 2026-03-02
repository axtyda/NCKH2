---
phase: implementation
title: Radio Component — Implementation Guide
description: Technical implementation notes and patterns for the radio button component
feature: radio-component
---

# Implementation Guide — Radio Component

## Development Setup

**How do we get started?**

- Ensure the frontend app runs locally following the main project README and `frontend/README.md`.
- Confirm `@phosphor-icons/react` is installed and available (used by other UI components).
- Verify `frontend/src/design-tokens.css` is loaded globally so radio styles can rely on shared tokens.
- Familiarize yourself with the Checkbox component implementation (structure, CSS, props) to mirror patterns.

## Code Structure

**How is the code organized?**

- `frontend/src/components/ui/Radio.jsx` — React component implementing the radio control.
- `frontend/src/components/ui/Radio.css` — Styles for base, color, state, and size variants.
- `frontend/src/pages/RadioDemo.jsx` — Dedicated demo page (mirroring CheckboxDemo) showcasing Base, Color, States, Size, and Cases. Reachable via “Radio Demo” button in `App.jsx`, wired alongside “Checkbox Demo”.

Conventions:

- Use functional components with hooks.
- Reuse naming and prop patterns from the Checkbox component (`color`, `size`, `disabled`, `label`, `onChange`).
- Apply BEM-like or utility class naming consistently with other UI primitives.

## Implementation Notes

**Key technical details to remember:**

- Use a visually hidden native `<input type="radio">`:
  - Keep it focusable and within the tab order.
  - Drive form participation via `name` and `value`.
  - Attach `onChange` and any additional input attributes via props.
- Wrap the input with a custom visual control:
  - Outer circle for the ring, inner circle (dot) only when checked.
  - Use CSS variables (e.g., `--radio-color`, `--radio-size`) to map from props to design tokens via classes/`data-` attributes.
- Provide both controlled and uncontrolled usage:
  - If `checked` is provided, treat component as controlled and rely on `onChange` + parent state.
  - If `checked` is undefined but `defaultChecked` is provided, let the browser manage input state.
- Expose `onChange(checked, value)` to simplify group usage.
- Respect `disabled` in both visual styling and behavior (no events, no hover/focus halo).

## Integration Points

**How do pieces connect?**

- Forms and settings screens:
  - Use `name` and `value` in groups so only one option is selected per group in uncontrolled forms.
  - For controlled forms (React state), use a wrapper container with `role="radiogroup"` and manage a single `selectedValue`.
- Design system:
  - Radio colors must pull from existing tokens in `design-tokens.css` (primary, secondary, info, success, warning, error, greys).
  - Add radio-specific size and halo tokens as needed; keep them documented.
- Accessibility:
  - For controlled groups, wrap radios in a container with `role="radiogroup"` and appropriate `aria-label` or `aria-labelledby`.
  - Ensure focus-visible styles match or complement the rest of the design system.

## Error Handling

**How do we handle failures?**

- Fail fast in development for clearly invalid prop combinations (e.g., warn in dev if `checked` is used without `onChange` in controlled mode).
- Keep runtime errors unlikely by:
  - Guarding against undefined `onChange` when accessed.
  - Accepting unknown `color` values gracefully by falling back to `default`.

## Performance Considerations

**How do we keep it fast?**

- Keep Radio as a simple, memo-friendly leaf component:
  - Avoid heavyweight logic or context usage unless a future `RadioGroup` abstraction requires it.
- Prefer CSS transitions over JavaScript for hover and state changes.
- Ensure rapid re-renders in large forms by keeping prop objects stable where possible.

## Security Notes

**What security measures are in place?**

- Radios operate entirely on the client side and hold no sensitive data by themselves.
- Follow general frontend security best practices (no direct HTML injection from labels without sanitization).

