# UI/UX Pro Max Audit — Button Components

Audit against ui-ux-pro-max skill guidelines (UX domain + React stack + Pre-Delivery Checklist).

---

## UX Domain Findings

| Rule | Requirement | Button Status |
|------|-------------|---------------|
| **Focus States** | Visible focus rings | ✅ `.btn:focus-visible` with box-shadow ring |
| **ARIA Labels** | aria-label for icon-only | ⚠️ Added when `ariaLabel` provided; no enforcement when missing |
| **Color Contrast** | 4.5:1 minimum | ✅ Design tokens; white on semantic colors meets WCAG |
| **Motion Sensitivity** | prefers-reduced-motion | ✅ `@media (prefers-reduced-motion: reduce)` removes transitions |
| **Color Only** | Icons/text with color | ✅ Buttons have text; icons are supplemental |

---

## React Stack Findings

| Rule | Requirement | Button Status |
|------|-------------|---------------|
| **Semantic HTML** | Use `<button>` not div | ✅ Native `<button>` |
| **Default props** | Default parameters | ✅ `color='primary'`, `size='medium'`, etc. |
| **Small & focused** | Single responsibility | ✅ Button only handles button concerns |

---

## html-tailwind (Button-specific)

| Rule | Requirement | Button Status |
|------|-------------|---------------|
| **Icon buttons** | aria-label on icon buttons | ⚠️ Required when icon-only; no runtime warning |
| **Focus visible** | focus-visible (keyboard only) | ✅ `:focus-visible` used |
| **Reduced motion** | motion-reduce support | ✅ Transitions removed |
| **Touch targets** | 44px min on mobile | ✅ Docs: kiosk use medium+; small ~30px |
| **Button sizing** | Consistent dimensions | ✅ Four sizes via design tokens |
| **Transitions** | 150–300ms | ✅ 200ms |

---

## Pre-Delivery Checklist

### Visual Quality
| Item | Status |
|------|--------|
| No emojis as icons | ✅ Phosphor SVG only |
| Consistent icon set | ✅ Phosphor only |
| Hover states don't cause layout shift | ✅ Color/opacity only, no scale |
| Theme colors | ✅ design-tokens.css vars |

### Interaction
| Item | Status |
|------|--------|
| cursor-pointer | ✅ `.btn { cursor: pointer }` |
| Hover feedback | ✅ Darker shade on hover |
| Transitions 150–300ms | ✅ 200ms |
| Focus states visible | ✅ :focus-visible ring |

### Accessibility
| Item | Status |
|------|--------|
| Color not sole indicator | ✅ Text + optional icons |
| prefers-reduced-motion | ✅ Respected |

---

## Gap: Icon-Only Without ariaLabel

**Skill:** "Add aria-label for icon-only buttons" / "Icon button without label" = Bad  
**Current:** We add `aria-label` only when consumer passes `ariaLabel`. No warning when `isIconOnly && !ariaLabel`.

**Recommendation:** Add dev-time `console.warn` when icon-only without `ariaLabel`.
