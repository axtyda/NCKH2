---
phase: requirements
title: Requirements & Problem Understanding
description: Clarify the problem space, gather requirements, and define success criteria
---

# Requirements & Problem Understanding — Mobile History & Receipts

## Problem Statement
**What problem are we solving?**

- Parking customers (primarily **logged-in members with an account**) currently have no self-service way on mobile to review their past parking sessions or retrieve receipts; all information is tied to operator systems or physical tickets/cards.
- The backend session module already records rich session and billing data (`Session.bill`, `bill.receipt`). For members whose parking is covered by a membership, `Session.bill.amount` may often be `0`, but the receipt still represents proof of parking (time, location, membership coverage) rather than a monetary charge.
- Without a history and receipts view in the mobile app, users cannot verify how their membership was applied, track past visits, or use receipts as proof for reimbursement, accounting, or compliance—even when the payment amount is zero.

**Primary users:** Authenticated members who have purchased at least one membership and been issued a private RFID card; guests and walk-in customers without an account are out of scope. The mobile app should gate access to history/receipts based on this rule (no membership or no RFID card → no History access).

## Goals & Objectives
**What do we want to achieve?**

- Provide a mobile screen showing a user’s past and ongoing parking sessions (history) using existing `/api/sessions` APIs.
- Allow users to open a specific session to see detailed information including timestamps, lot, vehicle, list price, membership or discount applied, final amount billed (which may be `0`), payment method (if any), and receipt details.
- Ensure that history and receipt data respects access control (users only see their own sessions) and never expose sensitive internal fields.
- Support reasonable performance and pagination so history remains usable even for frequent parkers.

### Non-goals

- Allowing users to edit, cancel, or dispute sessions directly from the history/receipts screens (these flows are out of scope for this feature).
- Generating or downloading PDF or other file-based receipt exports in the mobile app (v1 is in-app viewing only).
- Supporting guest/anonymous users or walk‑in customers without an account; the mobile app (and this feature) is not available to them.

## User Stories & Use Cases
**How will users interact with the solution?**

- As a parking customer, I want to **see a list of my past parking sessions** so I can review where and when I parked.
- As a parking customer, I want to **tap a session to view details and receipt info** (amount, payment method, date/time) so I can confirm billing and use it for expense claims.
- As a parking customer, I want to **filter or quickly scan my history** (e.g. by date or status) so I can find relevant entries faster.
- As a parking customer, I want to **view history even if I currently have no active session**, as long as I’m logged into my account.
- As an operator/admin, I want the mobile history feature to **reuse the existing session module and authorization rules** rather than introduce a parallel implementation.

## Success Criteria
**How will we know when we're done?**

- Mobile app can fetch a paginated list of sessions for the logged-in user via `/api/sessions` (with appropriate filters).
- Mobile app can fetch a single session via `/api/sessions/:session_id` and display key receipt information (list price, membership/discount coverage, total amount charged which may be `0`, payment method if applicable, paid status, timestamps).
- Users cannot see or access sessions that do not belong to them (for non-admin roles).
- Performance is acceptable for typical users (e.g. first page of history for a user with up to 200 sessions loads within ~2 seconds on a typical mobile network, and subsequent paginated loads complete within ~1.5 seconds).
- History retention works as expected for members (e.g. at least the last 12 months of sessions are available in the mobile UI, or whatever policy is agreed with stakeholders).

## Constraints & Assumptions
**What limitations do we need to work within?**

- Backend session API is already defined (see `knowledge-session.md` and `knowledge-session-controller.md`) and should not be heavily refactored; we will build on top of existing handlers.
- Auth for mobile users must be in place (`mobile-user-auth` feature) so user JWTs correctly set `req.user.id` and `req.user.role` for filtering in session controllers.
- Initial version focuses on viewing and not on modifying sessions (no cancel/dispute flows in this feature).
- Receipt data will be textual and numeric; PDF export or share-as-file behavior is out of scope for this feature.
- Mobile access is limited to authenticated members; only users with an account can log in and use the app. Guest/anonymous users cannot access the mobile app or history/receipts.
- The history/receipts feature should be available only after the user has purchased their first membership and been issued their private RFID card; accounts without any membership yet should not see or use this feature.
- For membership-covered sessions, it is expected that `Session.bill.amount` can be `0`; the UI must still treat these as valid sessions with meaningful receipt information (e.g. show membership usage instead of a monetary charge).

## Questions & Open Items
**What do we still need to clarify?**

- What exact subset of `Session` fields should be exposed to mobile clients (e.g. hide internal events, raw bill computation details)?
- Do we need additional filters in `/api/sessions` specifically for mobile (e.g. date range, status) or can we reuse existing query parameters?
- Should the mobile app support any “export” or “share” behavior for receipts (e.g. share text/email), or is in-app viewing sufficient for v1?
- How far back in time should history be available in the mobile UI (all time vs recent months), and does this differ for members vs other roles?
- For sessions where `Session.bill.amount` is `0`, what is the exact UX copy (e.g. show “Covered by membership” vs “Free”) and what billing/membership fields are needed from the backend to support this?
- How should the UI behave for edge cases such as: no history at all, backend errors/timeouts when fetching history, or sessions that predate the user’s current membership plan?

