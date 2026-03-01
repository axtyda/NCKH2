---
phase: testing
title: Testing — Frontend Setup (Electron Blank App)
description: Testing strategy for the Electron blank app and API connectivity.
---

# Testing: Frontend Setup

## Test Coverage Goals
**What level of testing do we aim for?**

- **Blank app:** Focus on smoke and integration. Unit tests for any small helpers (e.g. API base URL resolver) if introduced.
- **Integration:** App starts and loads renderer; health check reaches backend when it is running.
- **E2E:** Optional for this phase; can add later when real flows exist (e.g. login). Manual "run app and click health check" is acceptable for M2.

## Unit Tests
**What individual components need testing?**

### Config / API client (if implemented)
- [ ] Test case 1: API base URL is read from env/config and has trailing slash (or not) per contract.
- [ ] Test case 2: Optional API client: `get()` appends path to base URL and adds `Authorization` when token is set.

### Minimal logic in renderer
- If only static HTML + one fetch call, unit tests may be unnecessary for the blank phase. Add when introducing logic (e.g. login form validation).

## Integration Tests
**How do we test component interactions?**

- [ ] **App boot:** Electron main process starts and creates a window (can use Electron’s test utilities or a simple script that spawns the app and checks exit code or window title).
- [ ] **Health check:** With backend running, renderer (or a small Node script using same config) calls `GET /` and receives `{ "status": "ok" }`. Can be implemented as a small Node script run in CI if renderer is hard to automate (e.g. `node scripts/healthCheck.js` that uses `frontend` config).

## End-to-End Tests
**What user flows need validation?**

- [ ] **Manual:** Developer runs `npm run start` in frontend directory, sees window with placeholder text, clicks "Health check" (if implemented) and sees success when backend is up.
- Optional automated E2E (e.g. Playwright/Spectron) in a later phase when UI grows.

## Test Data
**What data do we use for testing?**

- No persistent test data in the app. Backend health endpoint needs no auth. For future login tests, use test admin from backend seed (see backend README / `scripts/seedAdmin.js`).

## Test Reporting & Coverage
**How do we verify and communicate test results?**

- If unit tests exist: `npm run test` (and optionally `npm run test -- --coverage`) from frontend directory.
- Document in README: "Run backend, then run frontend and verify health check in UI."

## Manual Testing
**What requires human validation?**

- [ ] App opens and shows placeholder content.
- [ ] Setting API base URL (env or config) and clicking health check shows "ok" when backend is running, and an error message when backend is down or URL wrong.
- [ ] No console errors in renderer for the minimal flow.

## Performance Testing
**Not required for blank app.** When adding real screens, consider load time of first view.

## Bug Tracking
**How do we manage issues?**

- Use existing project issue process. For "frontend setup," bugs might include: app won’t start, wrong API URL used, CORS errors when calling backend. Document workarounds (e.g. use dev server instead of file protocol) in README or implementation doc.
