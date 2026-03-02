---
phase: design
title: Radio Component — Design
description: Technical design for universal radio button component
feature: radio-component
---

# System Design & Architecture — Radio Component

## Key Design Documents

- **[Frontend Design System](frontend-design-system.md)** — Typography, grid, and color tokens. The Radio component must follow this.
- **Reference:** `frontend/src/assets/radio_ref.png` — Visual spec for BASE, COLOR, STATES, SIZE, and group “Cases”.

## Architecture Overview

The Radio component is a frontend UI primitive with no backend dependency. It lives under `frontend/src/components/ui/` and is consumed by forms and selection UIs across the app.

```mermaid
graph TD
  subgraph "Consumer Components"
    App[App.jsx]
    RadioDemo[RadioDemo.jsx]
    Forms[Forms / Filters / Settings]
    Admin[Admin Panels]
    Kiosk[Kiosk / Touch UIs]
  end

  subgraph "UI Primitives"
    Radio[Radio.jsx]
  end

  subgraph "Design System"
    Tokens[design-tokens.css]
    Phosphor[@phosphor-icons/react]
  end

  App --> RadioDemo
  RadioDemo --> Radio
  Forms --> Radio
  Admin --> Radio
  Kiosk --> Radio
  Radio --> Tokens
  Radio --> Phosphor
```

### Design Reference Summary (radio_ref.png)

| Category | Variants | Description |
|----------|----------|-------------|
| **BASE** | Unchecked, Checked | Circular control with grey ring when unchecked; solid colored inner dot when checked |
| **COLOR** | Default, Primary, Secondary, Info, Success, Warning, Error | Checked state ring and inner dot use semantic colors with white or light interior as needed |
| **STATES** | Primary, Hovered, Disabled, Checked + Hovered, Checked + Disabled | Hover shows subtle halo; Disabled uses greyed-out ring/dot and label |
| **SIZE** | Small, Medium | Two size variants with different diameters |
| **CASES** | Option groups | Vertical and horizontal radio groups demonstrating single selection (Radio Demo shows both layouts) |

## Data Models

Radio is a presentational, controlled/uncontrolled component with no persistent data model. Its interaction model is:

- Input: `checked`, `defaultChecked`, `name`, `value`, `disabled`, `color`, `size`.
- Output: `onChange(checked: boolean, value?: string)` events from user interaction.
- Grouping is handled by parent components via shared `name` and coordinated state.

## API Design (Component Interface)

### `Radio` Component Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `checked` | `boolean` | — | Controlled: whether this radio is selected. |
| `defaultChecked` | `boolean` | `false` | Uncontrolled: initial selected state. |
| `name` | `string` | — | HTML name used to group radios; required for native single-selection behavior in uncontrolled mode. |
| `value` | `string` | `''` | Value submitted with a form and passed to `onChange`. |
| `color` | `'default' \| 'primary' \| 'secondary' \| 'info' \| 'success' \| 'warning' \| 'error'` | `'primary'` | Semantic color used for checked ring and dot. |
| `size` | `'small' \| 'medium'` | `'medium'` | Visual size of the radio. |
| `disabled` | `boolean` | `false` | When true, radio is non-interactive and styled as disabled. |
| `label` | `string \| React.ReactNode` | — | Optional label rendered to the right of the control. |
| `className` | `string` | — | Additional class names for outer wrapper. |
| `ariaLabel` | `string` | — | `aria-label` when no visible label is provided. |
| `onChange` | `(checked: boolean, value?: string) => void` | — | Called when selection changes (ignored if disabled). |
| `id` | `string` | auto | Input id; used for `label` `htmlFor` when provided. |
| `...inputProps` | `React.InputHTMLAttributes<HTMLInputElement>` | — | Spread onto hidden native `<input type="radio">` (e.g., `form`, `required`). |

### Usage Examples

```jsx
import { Radio } from './components/ui/Radio';

// Base
<Radio label="UnChecked" name="base1" value="unchecked" />
<Radio label="Checked" name="base1" value="checked" defaultChecked />

// Colors
<Radio label="Primary" name="color" value="primary" defaultChecked color="primary" />
<Radio label="Error" name="color" value="error" defaultChecked color="error" />

// Sizes
<Radio label="Small" name="size" value="small" size="small" />
<Radio label="Medium" name="size" value="medium" size="medium" defaultChecked />

// Cases / group
const [choice, setChoice] = useState('option2');
const handleChange = (_, value) => setChoice(value);

<div role="radiogroup" aria-label="Options">
  <Radio name="options" value="option1" label="Option 1" checked={choice === 'option1'} onChange={handleChange} />
  <Radio name="options" value="option2" label="Option 2" checked={choice === 'option2'} onChange={handleChange} />
  <Radio name="options" value="option3" label="Option 3" checked={choice === 'option3'} onChange={handleChange} />
</div>
```

## Component Breakdown

- **`Radio.jsx`** — Primary component implementing structure, props, and event handling.
- **`Radio.css`** — Styles for base, color, states, and size variants using CSS variables and design tokens.
- **`RadioDemo.jsx`** — Dedicated demo page (mirroring `CheckboxDemo`) at `frontend/src/pages/RadioDemo.jsx` for visual verification against `radio_ref.png`. Sections: DEFAULT, COLOR, STATES, SIZE, CASES (Option 1–4 groups); Back button; reachable via a “Radio Demo” button from the main App.

### Radio Demo Page (mirroring Checkbox Demo)

- **Location:** `frontend/src/pages/RadioDemo.jsx`
- **App integration:** Add “Radio Demo” button in `App.jsx` alongside “Checkbox Demo”; render `RadioDemo` when selected (same pattern as `showCheckboxDemo`).
- **Sections:** DEFAULT (UnChecked, Checked) | COLOR (Default, Primary, Secondary, Info, Success, Warning, Error) | STATES (Primary, Hovered, Disabled unchecked/checked) | SIZE (Small, Medium) | CASES (vertical Option 1–4 group with one selected; optionally a second horizontal group to match reference).

### Structure

- Outer wrapper: `div` with flex alignment and gap between the circular control and label.
- Hidden native input: `<input type="radio">`, visually hidden but kept in the tab order for accessibility.
- Visual control:
  - Outer circle representing the ring/border.
  - Inner filled circle (dot) shown when checked.
  - Optionally uses a Phosphor icon if it simplifies rendering, but CSS alone should be sufficient.
- Label: `span` or `label` element associated with input via `htmlFor`.

## Visual Specification

### Color Mapping (Checked State)

| Variant | Ring/Dot Color (tokens) | Notes |
|---------|-------------------------|-------|
| `default` | `--color-grey-800` (ring), inner dot slightly lighter/darker as per design | Neutral/default selection. |
| `primary` | `--color-primary-main` | Matches primary actions. |
| `secondary` | `--color-secondary-main` | Purple or secondary accent. |
| `info` | `--color-info-main` | Informational blue/cyan. |
| `success` | `--color-success-main` | Success green. |
| `warning` | `--color-warning-main` | Warning orange. |
| `error` | `--color-error-main` | Error red. |

### States

| State | Unchecked | Checked |
|-------|-----------|---------|
| **Default** | Grey ring (`--color-grey-400`), empty center | Ring and inner dot in semantic color. |
| **Hovered** | Ring with subtle halo (`box-shadow` using primary/teal at low opacity) | Same as unchecked or checked plus halo. |
| **Disabled** | Faded grey ring, label text with reduced opacity, no hover | Faded semantic color or greyed-out ring/dot, label faded, pointer-events disabled. |

### Size Spec

| Size | Outer Diameter | Inner Dot | Label Spacing |
|------|----------------|-----------|---------------|
| Small | `--radio-size-sm` (e.g., 16px) | ~60–70% of outer | 8px gap to label. |
| Medium | `--radio-size-md` (e.g., 20px) | ~60–70% of outer | 8–12px gap to label. |

Add radio-specific tokens to `design-tokens.css` if missing:

- `--radio-size-sm: 16px;`
- `--radio-size-md: 20px;`

## Design Decisions

- **Native input for semantics:** Use a visually hidden `<input type="radio">` to get correct semantics, form integration, and keyboard behaviors “for free,” layered under a custom visual control.
- **CSS over SVG:** Prefer CSS-based circles for ring and inner dot instead of a custom SVG, to keep implementation simple and flexible. If an icon is needed for a specialized state, use Phosphor.
- **Alignment with Checkbox:** Mirror naming (`color`, `size`, `disabled`, `label`, `onChange`) and styling approach of the Checkbox component for consistency and reuse of patterns.
- **ARIA & keyboard:** The visually hidden native `<input type="radio">` preserves browser arrow-key and Space/Enter behavior for both controlled and uncontrolled usage. Parent wrappers should use `role="radiogroup"` and `aria-label` for screen readers. Custom keyboard handlers are only needed if native behavior proves insufficient (e.g., non-standard layouts).
- **Prefers-reduced-motion:** Wrap transitions and hover effects with `@media (prefers-reduced-motion: no-preference)` and provide minimal animation otherwise.

### Alternatives Considered

- **Pure native radios with default styling** — Rejected because they cannot match the reference design or the design system’s color tokens and states.
- **Complex `RadioGroup` abstraction in v1** — Deferred to reduce scope. The first iteration focuses on a robust `Radio` primitive, with composition patterns documented; a dedicated `RadioGroup` can be added later if teams need a higher-level abstraction.

## Non-Functional Requirements

- **Accessibility**
  - Radio remains keyboard-focusable via the hidden native input.
  - Arrow keys and Space/Enter are provided by native radio behavior; no custom keyboard handlers required when radios share a `name` and are siblings.
  - Focus-visible style is clearly visible and meets contrast requirements.
- **Performance**
  - Component is lightweight, without unnecessary re-renders or heavy dependencies.
  - Styles rely on CSS variables and classes; no dynamic inline styles except where necessary.
- **Consistency**
  - Uses the same typography and spacing rules as Checkbox and other form controls.
  - Color usage respects tokens and dark/light themes if applicable.
- **Security:** N/A — client-side UI component; no sensitive data or auth logic.
- **Reliability/availability:** N/A — no backend or network dependency.

