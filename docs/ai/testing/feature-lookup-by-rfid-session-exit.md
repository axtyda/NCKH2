---
phase: testing
title: Lookup-by-RFID API for Session Exit – Testing
description: Testing strategy and cases for RFID-based session lookup at exit
---

# Testing Strategy

## Before-Testing Requirements (Postman & Manual)

All manual and Postman tests for lookup-by-RFID depend on the following. Configure each before running requests.

### 1. Environment (backend)

| Requirement | How to configure |
|-------------|------------------|
| **Node.js** | Use a supported LTS version (e.g. 18+). Run `node -v`. |
| **MongoDB** | Running and reachable. Default: `mongodb://localhost:27017`. Set `MONGODB_URI` in `.env` if different. **Standalone is supported:** complete session and exit flows use optional transactions (replica set when available; otherwise same operations run without a transaction so local/dev works without a replica set). |
| **Backend .env** | Copy `backend/.env.example` to `backend/.env`. Fill at least: `MONGODB_URI`, `PORT`, `JWT_SECRET`, `DEFAULT_GUEST_USER_ID`. |
| **DEFAULT_GUEST_USER_ID** | Must match the guest user used by seed (e.g. `G0000000000`). Used by `SessionService.resolveUserFromRfid` for GuestCard scans. |
| **JWT_SECRET** | Same value used when issuing tokens (admin login). Required for `authenticate` middleware. |
| **PORT** | Backend listen port (e.g. `3000`). Postman `baseUrl` must match (e.g. `http://localhost:3000`). |

### 2. Database and seed data

| Requirement | How to configure |
|-------------|------------------|
| **Admin user** | Run `cd backend && node scripts/seedAdmin.js`. Uses `SEED_ADMIN_USER`, `SEED_ADMIN_PASSWORD` from `.env` (defaults: `admin` / `admin123`). |
| **Demo data** | Run `cd backend && node scripts/seedDemoData.js`. Creates: guest user (= `DEFAULT_GUEST_USER_ID`), member user + RFID, GuestCards, lot. |
| **GuestCard (in use)** | Seed creates `SEED_GUEST_CARD_ID` (default `CARD-GUEST-001`). Use this RFID for “guest with ongoing session” after creating a guest session. |
| **GuestCard (fresh)** | Seed creates `SEED_FRESH_GUEST_CARD_ID` (default `CARD-FRESH-001`). This card has no session; use for “no ongoing session” response. |
| **Member RFID** | Seed sets `SEED_MEMBER_RFID_1` (default `RFID-MEMBER-001`). Use for “member with ongoing session” after creating a member session. |
| **Lot** | Seed creates `SEED_LOT_ID` (default `LOT-1`). Use as `lot_id` in lookup when filtering by lot. |

Optional `.env` for seed (see `backend/.env.example`):

- `SEED_GUEST_CARD_ID`, `SEED_FRESH_GUEST_CARD_ID`, `SEED_MEMBER_RFID_1`, `SEED_LOT_ID`, `DEFAULT_GUEST_USER_ID`, `SEED_MEMBER_USER`, `SEED_MEMBER_PASSWORD`, `SEED_GUEST_PASSWORD`.

### 3. Auth token (JWT)

| Requirement | How to configure |
|-------------|------------------|
| **Obtain token** | `POST {{baseUrl}}/api/admins/login` with body: `{"user_name":"admin","password":"admin123"}` (or your `SEED_ADMIN_USER` / `SEED_ADMIN_PASSWORD`). |
| **Use in Postman** | Copy `data.token` from the login response into the collection variable **`authToken`**. All session requests use `Authorization: Bearer {{authToken}}`. |
| **Role** | Admin token has role `admin`, which is allowed for `guest-entry` and all session endpoints. |

### 4. Postman collection variables

Set these in the collection (or environment) before running lookup-by-RFID requests:

| Variable | Example / description |
|----------|------------------------|
| **baseUrl** | `http://localhost:3000` (must match backend `PORT`) |
| **authToken** | JWT from admin login (see above) |
| **lotId** | `LOT-1` (or your `SEED_LOT_ID`) |
| **testGuestRfid** | `CARD-GUEST-001` – guest card that has an **ongoing** session (create one via “GUEST FLOW – 1. Guest entry” first) |
| **testFreshCardRfid** | `CARD-FRESH-001` – guest card with **no** session (from seed) |
| **testMemberRfid** | `RFID-MEMBER-001` – member RFID that has an **ongoing** session (create via “MEMBER FLOW – 1. Member entry” first) |

### 5. Creating “ongoing” sessions for lookup

- **Guest with session:** Run **Session Controller – Entry→Exit Flows** → “GUEST FLOW – 1. Guest entry” (use `guestRfid` = `CARD-GUEST-001`, `guestUserId` = your `DEFAULT_GUEST_USER_ID`, `lotId` = `LOT-1`). Do not complete the session; then run lookup-by-RFID with `rfid=CARD-GUEST-001`.
- **Member with session:** Run “MEMBER FLOW – 1. Member entry” (use `memberRfid` = `RFID-MEMBER-001`, `lotId` = `LOT-1`). Do not exit; then run lookup-by-RFid with `rfid=RFID-MEMBER-001`.

### 6. Summary checklist

- [ ] MongoDB running; `backend/.env` configured (including `DEFAULT_GUEST_USER_ID`, `JWT_SECRET`, `PORT`).
- [ ] `node scripts/seedAdmin.js` and `node scripts/seedDemoData.js` run successfully.
- [ ] Backend server started (`npm run dev` or `node server.js` in `backend`).
- [ ] Postman: `baseUrl`, `authToken` (from admin login), `lotId`, `testGuestRfid`, `testFreshCardRfid`, `testMemberRfid` set.
- [ ] For “guest/member with session” cases: at least one guest entry or member entry performed so an ongoing session exists for that RFID.

---

## Test Coverage Goals
**What level of testing do we aim for?**

- Unit tests:
  - 100% coverage of the new `lookupByRfid` controller logic (happy paths + edge cases).
  - Additional coverage for `SessionService.resolveUserFromRfid` behaviors as they apply to this endpoint.
- Integration tests:
  - Critical RFID lookup flows (guest, member, no session, unknown RFID) via HTTP.
- Manual tests:
  - Exit gate flows using Postman or UI, verifying that RFID lookup does not accidentally complete sessions.

## Unit Tests
**What individual components need testing?**

### Component/Module 1 – SessionController.lookupByRfid
- [x] Test case 1: Missing `rfid` query param returns 400 with clear message (unit + integration).
- [x] Test case 2: Guest RFID with one ongoing session returns 200 with a single session in `data` (integration).
- [x] Test case 3: Member RFID with one ongoing session returns 200 with a single session in `data` (integration: member user + rfid_cards + active membership + Session).
- [x] Test case 4: Valid RFID with no ongoing sessions returns 200 with empty `data` (unit + integration).
- [x] Test case 5: Unknown RFID surfaces `ApiError` and returns 400 (unit + integration).
- [x] Test case 6: Multiple ongoing sessions for same user (across lots); optional `lot_id` filters (integration).

### Component/Module 2 – SessionService.resolveUserFromRfid (behavior reused)
- [x] Test case 1: Active GuestCard + configured `DEFAULT_GUEST_USER_ID` returns guest user.
- [x] Test case 2: Active member RFID with active membership returns member user.
- [x] Test case 3: Unknown RFID throws `ApiError` as expected.

## Integration Tests
**How do we test component interactions?**

- [x] Integration scenario 1: Guest RFID with ongoing session → `lookup-by-rfid` returns that session (`SessionLookupByRfid.integration.test.js`).
- [x] Integration scenario 2: Member RFID with ongoing session → `lookup-by-rfid` returns that session (`SessionLookupByRfid.integration.test.js`).
- [x] Integration scenario 3: Scan GuestCard with no ongoing session → 200, “No ongoing session”, empty data.
- [x] Integration scenario 4: Unknown RFID → 400 (not 500).

## End-to-End Tests
**What user flows need validation?**

- [ ] User flow 1: Guest enters with GuestCard, parks, exits; operator scans card:
  - RFID lookup returns session → operator confirms details → exit flow proceeds with billing and completion.
- [ ] User flow 2: Member enters with RFID, then exits via RFID re-scan:
  - RFID lookup returns session → membership-covered logic can be applied by existing exit APIs.
- [ ] User flow 3: Lost card scenario:
  - Card is found by another person; operator scans it and sees **no ongoing session**, recognizing the card is not currently in use.

## Test Data
**What data do we use for testing?**

- Use `scripts/seedDemoData.js` to seed:
  - One guest user tied to `DEFAULT_GUEST_USER_ID`.
  - One GuestCard (`SEED_GUEST_CARD_ID`) for guest flow.
  - One member user with RFID (`SEED_MEMBER_RFID_1`).
  - One lot (`SEED_LOT_ID`) for session creation.
- Additional fixtures:
  - A second GuestCard that is never used for a session to test the “fresh card” edge case.

## Test Reporting & Coverage
**How do we verify and communicate test results?**

- **Unit / integration (Jest):**
  - `cd backend && npm test -- --runTestsByPath __tests__/SessionController.lookupByRfid.test.js`
  - `cd backend && npm test -- --runTestsByPath __tests__/SessionLookupByRfid.integration.test.js`
  - `cd backend && npm test -- --coverage`
- **Manual / Postman:**
  - Collection: `backend/postman/session-controller-manual-tests.postman_collection.json` (requests 8b, 8b-m, 8c, 8d, 8e).
  - See [Before-Testing Requirements](#before-testing-requirements-postman--manual) and [Postman Tests](#postman-tests-lookup-by-rfid).
- Report:
  - Ensure new controller tests and any added service tests reach 100% branch coverage.
  - Document any intentional gaps and rationale.

## Postman Tests (Lookup-by-RFID)

Collection: **Session Controller – Manual Tests**  
File: `backend/postman/session-controller-manual-tests.postman_collection.json`

Import the collection, set [variables and auth](#before-testing-requirements-postman--manual) as above, then run:

| # | Request name | Purpose | Expected |
|---|----------------|--------|----------|
| 8b | Lookup by RFID – guest card with ongoing session | GuestCard with active session | **200** – `message` “Ongoing sessions found for RFID”, `data` array with one session (user + lot attached), session `status` = `ongoing`. |
| 8b-m | Lookup by RFID – member card with ongoing session | Member RFID with active session | **200** – same shape; session belongs to member user. |
| 8c | Lookup by RFID – fresh card (no session) | Known card, no session | **200** – `message` “No ongoing session for this RFID”, `data` = `[]`. |
| 8d | Lookup by RFID – unknown card (400) | RFID not in GuestCard nor user | **400** – `message` e.g. “Unknown RFID card”. |
| 8e | Lookup by RFID – missing rfid (400) | No `rfid` query param | **400** – validation message (e.g. “rfid is required”). |

- **8b** and **8b-m** require an ongoing session for that RFID (create via Entry→Exit Flows guest/member entry first).
- **8c** uses `testFreshCardRfid` (e.g. `CARD-FRESH-001`) from seed; no session should exist for this card.
- **8e** calls `GET /api/sessions/lookup-by-rfid` with no query string (or without `rfid`).

Optional: use **Session Controller – Entry→Exit Flows** to create guest/member sessions before running 8b and 8b-m.

## Manual Testing
**What requires human validation?**

- Postman / API client checks (see [Postman Tests](#postman-tests-lookup-by-rfid) and [Before-Testing Requirements](#before-testing-requirements-postman--manual)):
  - Scan demo GuestCard with an ongoing session → verify correct session details and that status remains `ongoing`.
  - Scan the same card again after exit completion → verify “no ongoing session” response.
  - Scan demo member RFID with ongoing session → verify correct session is returned.
  - Scan a “fresh” guest card not associated with any session → verify graceful “no ongoing session” response.
  - Scan an unknown RFID → verify 400 “Unknown RFID card”.
  - Call endpoint without `rfid` → verify 400 validation error.

