---
phase: design
title: Button Components — Design
description: Technical design for reusable button primitives
feature: button-components
---

# System Design & Architecture — Button Components

## Key Design Documents

- **[Frontend Design System](frontend-design-system.md)** — Typography, grid, and color tokens. Button must follow this.
- **Reference:** `frontend/src/assets/buttons_ref.png` — Visual spec for COLOR, STATES, ICON, SIZE.

## Architecture Overview

Button is a leaf component in the frontend; it has no backend dependency. It lives under `frontend/src/components/ui/` and is consumed by layout and page components.

```mermaid
graph TD
  subgraph "Consumer Components"
    App[App.jsx]
    TitleBar[TitleBar.jsx]
    Future[Future Admin/Kiosk Pages]
  end

  subgraph "UI Primitives"
    Button[Button.jsx]
  end

  subgraph "Design System"
    Tokens[design-tokens.css]
    Phosphor[@phosphor-icons/react]
  end

  App --> Button
  TitleBar --> Button
  Future --> Button
  Button --> Tokens
  Button --> Phosphor
```

## Data Models

N/A — Button is a presentational component with no persistent data.

## API Design (Component Interface)

### Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `color` | `'inherit' \| 'primary' \| 'info' \| 'success' \| 'warning' \| 'error' \| 'black' \| 'white'` | `'primary'` | Semantic color variant |
| `size` | `'small' \| 'medium' \| 'large' \| 'x-large'` | `'medium'` | Button dimensions |
| `disabled` | `boolean` | `false` | Disabled state (no hover, no click) |
| `startIcon` | `ReactNode` (Phosphor icon) | — | Icon before label |
| `endIcon` | `ReactNode` (Phosphor icon) | — | Icon after label |
| `type` | `'button' \| 'submit' \| 'reset'` | `'button'` | HTML button type |
| `className` | `string` | — | Additional CSS classes |
| `ariaLabel` | `string` | — | Passed as `aria-label` on the native `<button>`. Required when icon-only (no children). |
| `children` | `ReactNode` | — | Button label text |
| `onClick` | `(e) => void` | — | Click handler (ignored when disabled) |
| …rest | — | — | Spread to underlying `<button>` (e.g., `aria-*`, `data-*`) |

### Usage Examples

```jsx
import { Button } from './components/ui/Button';
import { Plus, Trash } from '@phosphor-icons/react';

<Button color="primary" size="medium">Save</Button>
<Button color="success" startIcon={<Plus size={16} />}>Add</Button>
<Button color="error" endIcon={<Trash size={16} />}>Delete</Button>
<Button size="small" disabled>Disabled</Button>
```

## Component Breakdown

- **Button.jsx** — Single component with variants via `data-*` or `--button-*` CSS custom properties.
- **Button.css** — Styles for color, size, states, icon layout. Uses design tokens only.

### Token Mapping (from design system + reference)

| Variant | Background (default) | Hover (darker) | Disabled |
|---------|----------------------|----------------|----------|
| primary | `--color-primary-main` | `--color-primary-dark` | `--color-grey-300` bg, `--color-grey-500` text |
| info | `--color-info-main` | `--color-info-dark` | same pattern |
| success | `--color-success-main` | `--color-success-dark` | same pattern |
| warning | `--color-warning-main` | `--color-warning-dark` | same pattern |
| error | `--color-error-main` | `--color-error-dark` | same pattern |
| black | `--color-grey-900` | `--color-grey-800` | same pattern |
| white | `--color-grey-100` | `--color-grey-200` | same pattern; text `--color-grey-900`; border `--color-grey-300` |
| inherit | inherit / `currentColor` | darker via filter or opacity | same pattern |

### Size Spec (derived from grid)

| Size | Padding | Font size | Icon size |
|------|---------|-----------|-----------|
| small | 8px 16px | 14px | 16px |
| medium | 12px 24px | 16px | 20px |
| large | 16px 32px | 18px | 24px |
| x-large | 20px 40px | 20px | 28px |

**Kiosk:** Use medium or larger for touch targets (small ≈30px height &lt; 44px minimum).

## Design Decisions

- **Single component with props** — Prefer one `Button` with `color`/`size`/`startIcon`/`endIcon` over multiple components (e.g., `PrimaryButton`, `SmallButton`).
- **CSS classes for variants** — Use BEM-like classes (e.g., `.btn--primary`, `.btn--medium`) for clarity and tree-shaking.
- **Icon size by `size` prop** — Component passes appropriate icon size to `startIcon`/`endIcon` when they are Phosphor icons; alternatively, consumer controls size.
- **Disabled = no pointer-events** — Ensure `onClick` does not fire when `disabled`; use `pointer-events: none` and `aria-disabled`.
- **Hover/active transitions** — Use 150–300ms duration for state changes (per ui-ux-pro-max).
- **Touch spacing** — Minimum 8px gap between adjacent buttons when in a group.
- **Active (pressed) state** — Deferred for v1. Hover and disabled cover reference spec. Add `:active` styling (e.g., darker shade) in a future iteration if desired.

## Interaction & Motion

- **Transition duration:** 150–300ms for hover, focus, and active state changes.
- **prefers-reduced-motion:** Respect `prefers-reduced-motion: reduce` — reduce or remove transitions when user prefers reduced motion.

## Non-Functional Requirements

- **Accessibility:** Focus ring visible (outline or box-shadow); `aria-label` when icon-only; `aria-disabled` when disabled.
- **Performance:** No heavy JS; pure CSS for states.
- **Maintainability:** All colors and sizes from design tokens; no magic numbers in component CSS.
