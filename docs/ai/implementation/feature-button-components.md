---
phase: implementation
title: Button Components — Implementation Guide
description: Technical notes for implementing button primitives
feature: button-components
---

# Implementation Guide — Button Components

## Development Setup

- Prerequisites: Node.js, npm; `frontend/` dependencies installed (`npm install`)
- No backend changes required
- Design tokens: `frontend/src/design-tokens.css` (imported via `index.css`)

## Code Structure

```
frontend/src/components/
├── ui/
│   ├── Button.jsx      # Button component
│   ├── Button.css      # Styles (design tokens only)
│   └── index.js        # Optional: export { Button }
```

## Implementation Notes

### Key Patterns

- **Props validation:** Use default props (`color: 'primary'`, `size: 'medium'`, `disabled: false`, `type: 'button'`).
- **Disabled handling:** Do not call `onClick` when `disabled`; use `pointer-events: none` and `aria-disabled="true"`.
- **Icon-only:** When `children` is empty/null and icon is present, require `ariaLabel` (or use `aria-label={ariaLabel}`) for accessibility.

### Token Usage

- Colors: `var(--color-primary-main)`, `var(--color-info-main)`, etc.
- Hover: use `-dark` variants (e.g., `--color-primary-dark`).
- Disabled: `--color-grey-300` (bg), `--color-grey-500` (text).
- Spacing: `var(--grid-xs)`, `var(--grid-sm)` where appropriate.

### Interaction & Motion

- Transition duration: 150–300ms for hover, focus, active states.
- Respect `prefers-reduced-motion: reduce` (reduce or remove transitions).
- Adjacent buttons: minimum 8px gap (`gap: 8px` or `margin` when in a group).

### Icon Integration

- Consumer passes Phosphor icon: `<Button startIcon={<Plus size={16} />}>Add</Button>`.
- Alternative: component can clone icon and inject `size` based on `size` prop.
- Use `display: flex`, `align-items: center`, `gap` for icon + text layout.

### BEM-like Classes

Example: `btn`, `btn--primary`, `btn--medium`, `btn--disabled`, `btn__icon`.

## Integration Points

- `App.jsx` — Health check button (replace or wrap with `Button`).
- `TitleBar.jsx` — Consider migrating `PlaceholderButton` / `WindowControlButton` later; not required for initial delivery.
- Future: Admin, Kiosk, Dashboard screens.

## Error Handling

- No API or async logic; standard React error boundaries apply.
- Invalid `color`/`size` → fallback to `primary`/`medium`.

## Performance Considerations

- Pure CSS for states; no heavy JS.
- No lazy loading needed for a single component.

## Security Notes

- Button is presentational; no sensitive data.
- Ensure `type="button"` for non-submit actions to avoid accidental form submission.
