---
phase: testing
title: Button Components — Testing Strategy
description: Test cases and quality assurance for button primitives
feature: button-components
---

# Testing Strategy — Button Components

## Test Coverage Goals

- Unit test coverage: 100% of Button component (rendering, props, accessibility)
- Integration: One proof usage in App or TitleBar
- Manual: Visual parity with reference image

## Unit Tests

### Button Component

- [ ] Renders with default props (color=primary, size=medium)
- [ ] Renders all 8 color variants with correct class/attribute
- [ ] Renders all 4 size variants
- [ ] Renders `startIcon` before children
- [ ] Renders `endIcon` after children
- [ ] Applies `disabled` (aria-disabled, no onClick when disabled)
- [ ] Renders with `type="submit"` and `type="reset"`
- [ ] Applies `className` and spreads rest props
- [ ] Uses `ariaLabel` when children empty and icon present
- [ ] Calls `onClick` when enabled, not when disabled

### Button.css / Visual

- [ ] Disabled state uses grey tokens (no color bleed)
- [ ] Hover state applies darker variant (manual or snapshot)

## Integration Tests

- [ ] Button used in App.jsx renders and Health check flow works
- [ ] Button with Phosphor icon renders icon correctly

## End-to-End Tests

- [ ] Health check button click triggers expected behavior
- [ ] Disabled button does not trigger action on click

## Test Data

- No fixtures; inline JSX for each variant.
- Mock `onClick` with `jest.fn()`.

## Test Reporting & Coverage

- Run: `npm run test -- --coverage` from `frontend/`
- Target: 100% for `Button.jsx`
- Coverage gaps: Document any excluded branches (e.g., dev-only) in this doc

## Manual Testing

- [ ] Compare each color variant to reference image
- [ ] Verify hover and disabled states
- [ ] Verify icon placement (start/end)
- [ ] Verify sizes (X-large, Large, Medium, Small)
- [ ] Keyboard: Tab to button, Enter/Space activates
- [ ] Screen reader: Icon-only button announces label

## Performance Testing

- Not applicable (static component)

## Bug Tracking

- Log deviations from reference in project issue tracker
- Regression: Re-run visual checklist after design token changes
