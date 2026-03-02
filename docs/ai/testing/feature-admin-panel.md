---
phase: testing
title: Admin Panel — Testing Strategy
description: Testing approach for the 13 admin screens and their integrations
feature: admin-panel
---

# Testing: Admin Panel

## Test Coverage Goals
**What level of testing do we aim for?**

- Unit test coverage: 100% for new API client, auth context, and utility code.
- Integration: Critical API flows (login, lots CRUD, sessions lookup, exit override).
- E2E: Key user journeys (login → navigate → perform CRUD on at least one entity).
- Alignment with [requirements](../requirements/feature-admin-panel.md) and [design](../design/feature-admin-panel.md) acceptance criteria.

## Unit Tests
**What individual components need testing?**

### Auth Context / API Client
- [ ] Login success: stores token, sets auth state.
- [ ] Login failure: handles 401, clears state, shows error.
- [ ] Logout: clears token and state.
- [ ] Request interceptor: adds `Authorization` header when token present.
- [ ] 401 response: triggers logout/redirect.

### Form / Validation (per screen)
- [ ] Login form: required fields, invalid credentials handling.
- [ ] Lot form: validation for required fields.
- [ ] Config form: schema-driven field rendering and validation.
- [ ] Session lookup: plate/RFID input validation.

### Screen Components (smoke)
- [ ] Each screen renders without crashing when given mock data.
- [ ] Empty states display correctly.
- [ ] Loading states display correctly.

## Integration Tests
**How do we test component interactions?**

- [ ] Login → receive JWT → subsequent request includes Authorization.
- [ ] Lots CRUD: create lot → list shows it → edit → delete.
- [ ] Zones: create zone under lot → update layout → create slot.
- [ ] Users: create user → grant membership → assign RFID.
- [ ] Sessions: lookup by plate returns session; exit override completes.
- [ ] Config: GET config → PATCH → GET reflects change (when no restart required).
- [ ] API error handling: 404, 500, network error display appropriately.

## End-to-End Tests
**What user flows need validation?**

- [ ] **Login flow:** Enter credentials → submit → redirect to dashboard/lots.
- [ ] **Lots flow:** Login → Lots → Create lot → Edit → List shows updated data.
- [ ] **Sessions flow:** Login → Sessions → Lookup by plate → View session → Exit override (when applicable).
- [ ] **Logout flow:** Logged in → Logout → Redirect to login → Cannot access protected route.
- [ ] **Route guard:** Unauthenticated → Navigate to /admin/lots → Redirect to login.

## Test Data
**What data do we use for testing?**

- Seed admin: `node scripts/seedAdmin.js` (see backend README).
- Test lots, zones, users, sessions: use Postman setup or seed scripts.
- Config: use default schema values; avoid modifying production config in tests.

## Test Reporting & Coverage
**How do we verify and communicate test results?**

- Run `npm run test -- --coverage` in frontend.
- Target: 100% for new auth/API code; ≥80% for screen components.
- Document coverage gaps and rationale (e.g. layout editor visual-only logic).

## Manual Testing
**What requires human validation?**

- [ ] UI/UX: Navigation, responsive layout, design system compliance.
- [ ] Accessibility: Keyboard navigation, screen reader basics.
- [ ] Cross-browser (Electron renderer): no regressions.
- [ ] Each screen: form submission, list pagination, error display.
- [ ] System log: list, detail, create/update/delete if exposed.
- [ ] Config: verify schema-driven form matches backend keys.

## Performance Testing
**How do we validate performance?**

- List pages: verify pagination works; no full-table load for large datasets.
- Dashboard: measure time to first meaningful paint; target <3s.
- Session lookup: response time <1s for typical query.

## Bug Tracking
**How do we manage issues?**

- Log issues with screen name and failing scenario.
- Severity: P0 (auth, data loss), P1 (blocking CRUD), P2 (UX), P3 (minor).
- Regression: re-run E2E suite before release.
