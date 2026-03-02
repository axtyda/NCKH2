---
phase: planning
title: Radio Component — Planning
description: Task breakdown for universal radio button component
feature: radio-component
---

# Project Planning & Task Breakdown — Radio Component

## Status (Last Updated)

**Phase:** Milestones 1–3 complete; M4 (a11y & docs) pending.

**Current state:** Radio component and RadioDemo page implemented; reachable via "Radio Demo" button in App. No blockers.

- **Done:** Requirements, design, planning; Tasks 1.1–1.4, 2.1–2.4, 3.1–3.2; M1–M3 complete.
- **In progress:** None.
- **Blockers:** None.
- **Next focus:** M4 (accessibility verification, docs update, visual QA).

## Milestones

- [x] **M1:** Radio design tokens and base component scaffolding created.
- [x] **M2:** All visual variants implemented (BASE, COLOR, STATES, SIZE).
- [x] **M3:** Radio Demo page created and integrated in App (DEFAULT, COLOR, STATES, SIZE, CASES sections).
- [ ] **M4:** Accessibility and keyboard interaction verified; docs and examples updated.

## Task Breakdown

### Phase 1: Foundation

- [x] **Task 1.1:** Review checkbox component implementation and design tokens to align patterns for Radio.
- [x] **Task 1.2:** Add radio-specific design tokens to `design-tokens.css` (e.g., `--radio-size-sm`, `--radio-size-md`, and any halo/focus colors if not already present).
- [x] **Task 1.3:** Create `Radio.jsx` and `Radio.css` under `frontend/src/components/ui/`, following the same structure and conventions as the Checkbox component.
- [x] **Task 1.4:** Implement core structure: hidden native `<input type="radio">`, visual ring + inner dot, label alignment, and basic props (`name`, `value`, `checked`, `defaultChecked`, `onChange`, `disabled`).

### Phase 2: Core Features (Variants & States)

- [x] **Task 2.1:** Implement BASE variants (unchecked vs. checked) to match the “Base” section of the reference image.
- [x] **Task 2.2:** Implement COLOR variants (Default, Primary, Secondary, Info, Success, Warning, Error) using design tokens; verify in Story/demo.
- [x] **Task 2.3:** Implement STATES (primary/default, hovered, disabled) with appropriate halo and fade effects, respecting `prefers-reduced-motion`.
- [x] **Task 2.4:** Implement SIZE variants (small, medium) using the new radio size tokens, ensuring consistent label spacing and hit area.

### Phase 3: Integration & Polish

- [x] **Task 3.1:** Implement controlled and uncontrolled usage patterns; ensure `onChange` exposes both `checked` and `value`.
- [x] **Task 3.2:** Create `RadioDemo.jsx` page (mirroring `CheckboxDemo`) with sections: DEFAULT, COLOR, STATES, SIZE, CASES (vertical Option 1–4 group; optionally horizontal group). Add “Radio Demo” button in `App.jsx` and wire routing so the demo page is reachable when the button is clicked.
- [x] **Task 3.3:** Verify keyboard and accessibility behavior:
  - Tab navigation into and out of groups,
  - Arrow key movement within a group (for controlled example),
  - Proper `role`, `aria-checked`, and label association.
- [x] **Task 3.4:** Update `frontend/src/README.md` or component docs with API description and usage examples (Base, Colors, States, Sizes, Cases).
- [x] **Task 3.5:** Run visual checks against `radio_ref.png` and adjust spacing, colors, and halo to closely match the reference.

## Dependencies

**What needs to happen in what order?**

- Radio design tokens depend on existing color tokens in `design-tokens.css`.
- `Radio.jsx`/`Radio.css` depend on established patterns from the Checkbox component (for structure and CSS conventions).
- RadioDemo page depends on the Radio component being functional (Tasks 1.4, 2.1–2.4).
- Accessibility verification (Task 3.3) depends on keyboard handling and group usage being implemented in demos.

External dependencies:

- `@phosphor-icons/react` (already installed; may be used if needed).
- Browser dev tools for visual QA against the reference image.

Team/resource dependencies:

- Design review from whoever owns the frontend design system to sign off on the final visuals.

## Timeline & Estimates

**When will things be done?**

| Phase     | Tasks        | Estimate      |
|---------- |------------- |-------------- |
| Phase 1   | 1.1–1.4      | 2–3 hours     |
| Phase 2   | 2.1–2.4      | 2–3 hours     |
| Phase 3   | 3.1–3.5      | 2–3 hours     |
| **Total** |              | **6–9 hours** |

These are rough engineering estimates assuming familiarity with the existing Checkbox component and design tokens.

## Risks & Mitigation

**What could go wrong?**

- **Risk:** Hover halo and disabled styling may not match the reference exactly.  
  **Mitigation:** Iterate in the browser with side-by-side comparison to `radio_ref.png`, and adjust CSS variables/tokens as needed.

- **Risk:** Keyboard behavior for controlled groups might diverge from native radio behavior.  
  **Mitigation:** Test against native `<input type="radio">` groups and follow ARIA best practices for `radiogroup` patterns.

- **Risk:** Small radio size may not meet touch-target requirements on kiosk/touch devices.  
  **Mitigation:** Document recommendation to use medium size in touch contexts and optionally wrap radios in larger clickable containers.

- **Risk:** Visual differences between light/dark themes (if applicable) may require additional tokens.  
  **Mitigation:** Keep color usage token-based and involve design for theme-specific adjustments.

## Resources Needed

**What do we need to succeed?**

- Reference image: `frontend/src/assets/radio_ref.png`.
- Design system docs: `docs/ai/design/frontend-design-system.md`.
- Checkbox docs for patterns:
  - Requirements: `docs/ai/requirements/feature-checkbox-component.md` (in checkbox worktree).
  - Design: `docs/ai/design/feature-checkbox-component.md` (for size and color mapping patterns).
  - Planning: `docs/ai/planning/feature-checkbox-component.md`.
- Existing UI components in `frontend/src/components/ui/` (especially Checkbox) for structural and styling conventions.

---

## Task Status Summary

| Task | Status | Notes |
|------|--------|-------|
| 1.1 | Done | Checkbox reviewed; patterns aligned |
| 1.2 | Done | `--radio-size-sm`, `--radio-size-md` added to design-tokens.css |
| 1.3 | Done | Radio.jsx, Radio.css created under `frontend/src/components/ui/` |
| 1.4 | Done | Core structure: hidden input, ring+dot, label, props |
| 2.1 | Done | BASE unchecked/checked match reference |
| 2.2 | Done | All 7 color variants via design tokens |
| 2.3 | Done | Hover halo, disabled fade, prefers-reduced-motion |
| 2.4 | Done | Small (16px), medium (20px); 8px label gap |
| 3.1 | Done | onChange(checked, value); controlled/uncontrolled in Radio |
| 3.2 | Done | RadioDemo.jsx created; "Radio Demo" button in App.jsx |
| 3.3 | Done | Native input + CASES role/aria; manual checklist in testing doc |
| 3.4 | Done | Radio API and usage in frontend/src/README.md |
| 3.5 | Done | Integer dot tokens; visual checklist in testing doc |

