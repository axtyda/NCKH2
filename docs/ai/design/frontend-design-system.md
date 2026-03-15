---
phase: design
title: Frontend Design System
description: Typography, grid, and color tokens for all frontend UIs in the Parking Lot Management System
---

# Frontend Design System

**All frontend UIs in this project must use this design system.** This ensures consistency across Admin, Kiosk, Dashboard, and any other UI surfaces.

## Icons

**Use the Phosphor icon set only.** No other icon libraries (e.g. Lucide, Heroicons, Font Awesome).

| Detail | Value |
|--------|-------|
| **Library** | [Phosphor Icons](https://phosphoricons.com/) |
| **React package** | `@phosphor-icons/react` |
| **Usage** | `import { IconName } from '@phosphor-icons/react'` |

Example: `import { House, Gear, CaretRight } from '@phosphor-icons/react'`

## Typography

| Role | Font Family | Use |
|------|-------------|-----|
| **Primary** | Public Sans | Headings, body text, primary UI content |
| **Secondary** | Barlow | Supporting text, labels, metadata, captions |

**Implementation:**
- Import fonts via Google Fonts: `Public Sans` and `Barlow`
- Use CSS variables: `--font-primary: 'Public Sans', sans-serif` and `--font-secondary: 'Barlow', sans-serif`

## Grid & Spacing

Use these spacing values for layout, gaps, padding, and margins:

| Token | Value | Use |
|-------|-------|-----|
| `--spacing-xs` | 24px | Compact layouts, tight padding |
| `--spacing-sm` | 32px | Default spacing between elements |
| `--spacing-md` | 40px | Section spacing, card padding |
| `--spacing-lg` | 80px | Major section breaks, hero spacing |

**Implementation:**
```css
--grid-xs: 24px;
--grid-sm: 32px;
--grid-md: 40px;
--grid-lg: 80px;
```

## Colors

### Primary (Green)
| Variant | Hex | CSS var |
|---------|-----|---------|
| lighter | #C8FAD6 | `--color-primary-lighter` |
| light | #5BE49B | `--color-primary-light` |
| main | #00a76f | `--color-primary-main` |
| dark | #007867 | `--color-primary-dark` |
| darker | #004B50 | `--color-primary-darker` |

### Secondary (Purple)
| Variant | Hex | CSS var |
|---------|-----|---------|
| lighter | #EFD6FF | `--color-secondary-lighter` |
| light | #C684FF | `--color-secondary-light` |
| main | #8E33FF | `--color-secondary-main` |
| dark | #5119B7 | `--color-secondary-dark` |
| darker | #27097A | `--color-secondary-darker` |

### Info
| Variant | Hex | CSS var |
|---------|-----|---------|
| lighter | #CAFDF5 | `--color-info-lighter` |
| light | #61F3F3 | `--color-info-light` |
| main | #00B8D9 | `--color-info-main` |
| dark | #006C9C | `--color-info-dark` |
| darker | #003768 | `--color-info-darker` |

### Success
| Variant | Hex | CSS var |
|---------|-----|---------|
| lighter | #D3FCD2 | `--color-success-lighter` |
| light | #77ED8B | `--color-success-light` |
| main | #22C55E | `--color-success-main` |
| dark | #118D57 | `--color-success-dark` |
| darker | #065E49 | `--color-success-darker` |

### Warning
| Variant | Hex | CSS var |
|---------|-----|---------|
| lighter | #FFF5CC | `--color-warning-lighter` |
| light | #FFD666 | `--color-warning-light` |
| main | #FFAB00 | `--color-warning-main` |
| dark | #B76E00 | `--color-warning-dark` |
| darker | #7A4100 | `--color-warning-darker` |

### Error
| Variant | Hex | CSS var |
|---------|-----|---------|
| lighter | #FFE9D5 | `--color-error-lighter` |
| light | #FFAC82 | `--color-error-light` |
| main | #FF5630 | `--color-error-main` |
| dark | #B71D18 | `--color-error-dark` |
| darker | #7A0916 | `--color-error-darker` |

### Grey (Neutrals)
| Shade | Hex | CSS var |
|-------|-----|---------|
| 100 | #F9FAFB | `--color-grey-100` |
| 200 | #F9FAFB | `--color-grey-200` |
| 300 | #DFE3E8 | `--color-grey-300` |
| 400 | #C4CDD5 | `--color-grey-400` |
| 500 | #919EAB | `--color-grey-500` |
| 600 | #637381 | `--color-grey-600` |
| 700 | #454F5B | `--color-grey-700` |
| 800 | #1C252E | `--color-grey-800` |
| 900 | #141A21 | `--color-grey-900` |

## Text selection

**All text in the app is unselectable** (no window blue selection). Implement with `user-select: none` globally so the UI behaves like a kiosk/desktop app without text selection highlight.

## Material UI v6 Integration

This project uses **Material UI (MUI) v6** for UI components. A custom MUI Theme (`frontend/src/theme.js`) is configured to map MUI's default palette and typography directly to the CSS variables defined in this document (e.g. `var(--color-primary-main)`). This ensures that all MUI components automatically inherit the project's design system (Public Sans font, specific colors).

**Guidelines for using MUI:**
- Use MUI components to speed up frontend development.
- Do not provide hardcoded hex colors to the `sx` prop. Instead, use semantic color variables or MUI's semantic props (e.g., `color="primary"`).
- The `<ThemeProvider>` must remain at the root of the app (`main.jsx`).

## Usage Guidelines

1. **Always use CSS variables** instead of hex values in components.
2. **Icons** → Use Phosphor icons only (`@phosphor-icons/react`).
3. **Text selection** → Keep global `user-select: none`; do not re-enable selection unless a specific control (e.g. input, code block) requires it.
4. **Primary text** → `font-family: var(--font-primary)`; **secondary text** → `var(--font-secondary)`.
5. **Spacing** → Use `var(--grid-xs)`, `var(--grid-sm)`, `var(--grid-md)`, `var(--grid-lg)`.
6. **Colors** → Use semantic tokens (e.g. `--color-success-main` for success states, `--color-error-main` for errors).

## Where to Find Tokens

- **CSS variables**: `frontend/src/design-tokens.css` (imported in `index.css`)
- **Icons**: `@phosphor-icons/react` (already installed in `frontend/`)
- **This doc**: `docs/ai/design/frontend-design-system.md`
