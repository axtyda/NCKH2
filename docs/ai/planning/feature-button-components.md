---
phase: planning
title: Button Components — Planning
description: Task breakdown and implementation order for button primitives
feature: button-components
---

# Project Planning & Task Breakdown — Button Components

## Current State (as of execute-plan)

**Implementation status:** Phase 1–3 implementation complete. Button component with all 8 color variants, 4 sizes, icon support, accessibility (focus ring, aria-label, prefers-reduced-motion). Integrated in App.jsx health check. M3 (unit tests) pending.

**Upcoming focus:** Unit tests (M3) per `docs/ai/testing/feature-button-components.md`.

**Risks/blockers:** None.

---

## Milestones

- [x] **M1:** Button component implemented with all variants (color, size, states, icons)
- [x] **M2:** Integration in at least one existing screen (App or TitleBar)
- [ ] **M3:** Unit tests and accessibility validation complete

## Task Breakdown

### Phase 1: Foundation

- [x] **Task 1.1:** Add button-specific tokens to `design-tokens.css` (if needed)
  - Add `--color-black`, `--color-white` if not present; verify disabled colors from greys
  - Subtask: Document size values (padding, font) as CSS vars for reuse

- [x] **Task 1.2:** Create `Button.jsx` and `Button.css` in `frontend/src/components/ui/`
  - Implement base button with `color`, `size`, `disabled`, `type`, `className`, `children`, `onClick`, rest props
  - Use design tokens for all colors; BEM-style classes for variants

### Phase 2: Core Features

- [x] **Task 2.1:** Implement all 8 color variants
  - primary, info, success, warning, error, black, white, inherit
  - Hover state (darker shade); disabled state (grey bg + grey text)

- [x] **Task 2.2:** Implement 4 size variants
  - small, medium, large, x-large — padding and font size per design table

- [x] **Task 2.3:** Implement icon support
  - `startIcon` and `endIcon` props; flex layout with gap
  - Icon size scales with button size (or consumer passes size)

- [x] **Task 2.4:** Accessibility
  - Focus-visible ring; `aria-label` when icon-only; `aria-disabled` when disabled
  - Transition duration 150–300ms; respect `prefers-reduced-motion: reduce`
  - Verify WCAG 4.5:1 contrast for text/icon on backgrounds

### Phase 3: Integration & Polish

- [x] **Task 3.1:** Replace or wrap one existing button (e.g., App.jsx health check) with new `Button`
  - Validate visual match to reference

- [x] **Task 3.2:** Export Button from `components/ui` and document usage in component README
  - Include kiosk touch-target guidance (medium or larger for touch screens)
  - Document 8px minimum gap between adjacent buttons in groups

## Dependencies

- Task 1.2 depends on 1.1 (tokens)
- Tasks 2.x depend on 1.2 (base component)
- Task 3.1 depends on 2.x (all variants done)
- Task 3.2 can run in parallel with 3.1

## Timeline & Estimates

| Phase | Tasks | Estimate |
|-------|-------|----------|
| Phase 1 | 1.1, 1.2 | 1–2 hours |
| Phase 2 | 2.1–2.4 | 2–3 hours |
| Phase 3 | 3.1, 3.2 | 0.5–1 hour |
| **Total** | | **~4–6 hours** |

## Risks & Mitigation

| Risk | Mitigation |
|------|------------|
| Color mismatch with reference | Use design-token hex values; compare screenshot to reference |
| Icon sizing inconsistent | Define icon size per `size` prop in design; document for consumers |
| Existing screens break | Use Button as additive first; migrate incrementally |

## Task Status Summary

| Phase | Task | Status |
|-------|------|--------|
| 1 | 1.1 Tokens | Done |
| 1 | 1.2 Button.jsx + Button.css | Done |
| 2 | 2.1 Color variants | Done |
| 2 | 2.2 Size variants | Done |
| 2 | 2.3 Icon support | Done |
| 2 | 2.4 Accessibility | Done |
| 3 | 3.1 Integration (App/TitleBar) | Done |
| 3 | 3.2 Export & documentation | Done |

## Resources Needed

- `frontend/src/design-tokens.css` — color and grid tokens
- `@phosphor-icons/react` — icons
- `docs/ai/design/frontend-design-system.md` — reference
- `frontend/src/assets/buttons_ref.png` — visual spec
