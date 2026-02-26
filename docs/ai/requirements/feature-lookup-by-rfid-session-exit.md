---
phase: requirements
title: Lookup-by-RFID API for Session Exit – Requirements
description: Clarify requirements for exiting sessions and verifying vehicles using RFID re-scan
---

# Requirements & Problem Understanding

## Problem Statement
**What problem are we solving?**

- At the exit gate, operators need a fast and reliable way to **verify that an RFID card presented actually belongs to the vehicle/person exiting**.
- Today, RFID is mainly used at **entry** to resolve a user (member or guest). At exit, the system relies primarily on license plate or pre-known session IDs, which:
  - Makes it harder to handle **lost tickets** or **suspicious scenarios** (e.g., someone finds a lost RFID guest card and tries to use it to exit).
  - Does not let operators **re-scan the card** to immediately pull up the current session.
- The current flow also risks accidentally **ending a session directly on RFID scan** if we overload “scan RFID” to mean “exit this session”.

Who is affected:
- **Parking admins / operators / guards** at exit gates.
- **Drivers** (guests or members) whose vehicles are leaving the lot.

Current situation/workaround:
- Operators primarily search for ongoing sessions by **license plate** (`lookupByPlate`) or by manually looking up a user/session in back-office tools.
- There is no dedicated **“lookup-by-RFID”** API at exit for:
  - Verifying that the card belongs to an ongoing session.
  - Handling **fresh / unused cards** gracefully.

## Goals & Objectives
**What do we want to achieve?**

Primary goals:
- Provide an API that, given an **RFID card scan at exit**, returns:
  - The **ongoing session** (if any) linked to that card/user.
  - Key details (license plate, lot, status, duration, bill summary if calculated).
  - A clear indication if **no ongoing session** exists for that card.
- Allow operators to use RFID re-scan for **verification** without automatically ending or modifying the session.

Secondary goals:
- Support both **guest cards** and **member RFID cards** consistently.
- Keep the API shape and error handling consistent with existing `SessionController` patterns (`message` / `data` / status codes).

Non-goals (out of scope):
- Changing how sessions are **created** at entry (RFID → DEFAULT_GUEST_USER_ID vs member resolution).
- Replacing or deprecating `lookupByPlate` – plate lookup remains supported.
- Automatically performing **exit/billing** on RFID scan (that will remain a separate step like `exitFlow` or `calculateExitBill` + `processPayment`).

## User Stories & Use Cases
**How will users interact with the solution?**

User stories:
- As a **parking guard at the exit gate**, when I **scan an RFID guest card**, I want to see the **current ongoing session**, including plate, lot, and duration, so I can confirm that this card actually belongs to this vehicle before I open the barrier.
- As a **parking admin**, when I **scan an RFID card** that currently has **no ongoing session**, I want to see a clear “no active session” response so I can detect **lost or misused cards**.
- As a **kiosk/exit device**, when I **re-scan an RFID card** that was already used at entry, I want to fetch the **current session context** to drive UI (e.g., show amount owed, plate, and confirmation screens) without ending the session yet.

Key workflows and scenarios:
- **Happy path – guest card in use:**
  - Guest enters using a GuestCard (mapped via `DEFAULT_GUEST_USER_ID`).
  - At exit, operator scans the same card.
  - System resolves RFID → user (guest or member) → finds ongoing session(s) for that user in the current lot → returns a single current session or a clear list if multiple.
- **Happy path – member card:**
  - Member enters with their personal RFID (`rfid_cards`).
  - At exit, member presents the card again.
  - System resolves RFID → member user → finds ongoing session for that user/lot → returns session details.

Edge cases to consider:
- **Fresh card / no ongoing session:**
  - RFID is known as a GuestCard or member card, but **no ongoing session** exists.
  - Response should be **200** with a clear `message` like “No ongoing session found for this RFID” and an **empty `data` array**.
- **Unknown RFID:**
  - Card is not in `GuestCard` nor in any user’s `rfid_cards`.
  - Should reuse existing `resolveUserFromRfid` semantics where appropriate, but for lookup we may want a **404/400** style “Unknown RFID card”.
- **Multiple ongoing sessions (unlikely but possible with shared guest user):**
  - Because `DEFAULT_GUEST_USER_ID` is shared, the system may have >1 ongoing session for that user across **different lots**.
  - Lookup endpoint should at minimum limit by **lot** (if provided) and/or return **all matching sessions** and let the caller disambiguate via plate or other fields.

## Success Criteria
**How will we know when we're done?**

- There is a documented HTTP endpoint (e.g. `GET /api/sessions/lookup-by-rfid`) that:
  - Accepts RFID (and optionally `lot_id`) as input.
  - Returns **200 with a `data` array** when it finds matching ongoing session(s).
  - Returns **200 with an empty `data` array** and a clear “no ongoing session” `message` when RFID is valid but not currently in use.
  - Returns an appropriate **4xx** error (e.g. 400) when RFID is unknown or the request is malformed.
- Manual tests:
  - Scanning a **guest card in use** returns its ongoing session.
  - Scanning a **member card in use** returns its ongoing session.
  - Scanning a **fresh/unused card** returns a “no ongoing session” result (not a server error).
  - Scanning an **unknown card** returns an error indicating “Unknown RFID card”.
- Implementation passes automated tests added for:
  - Service-level user/session resolution logic.
  - Controller behavior for the endpoint (happy path + edge cases).

## Constraints & Assumptions
**What limitations do we need to work within?**

Technical constraints:
- Must reuse existing **SessionService.resolveUserFromRfid** and `Session` querying patterns where sensible.
- Must respect existing **auth middleware** for `/api/sessions` (only authenticated callers).
- Should follow existing response shape: `{ message, data? }`.

Business constraints:
- RFID matching **alone is enough** for verification; plate is not strictly required as an input to this endpoint.
- The endpoint targets **ongoing sessions only**; completed or deleted sessions are out of scope for this lookup.

Assumptions:
- Exit kiosks / operator tools can provide **RFID** and (optionally) **lot_id** in the request.
- For now, we accept the shared `DEFAULT_GUEST_USER_ID` pattern; we will handle multiple sessions per guest user by returning a **list**, not silently picking one.

## Questions & Open Items
**What do we still need to clarify?**

- Should the endpoint always **return a list** of sessions (possibly empty), or should it:
  - Return 404 when no session exists, and
  - Return 409 if more than one candidate is found (forcing UI to handle ambiguity)?
- Should we support filtering by **status** beyond `ongoing` (e.g. “most recent completed for this RFID”) in a later iteration?
- Do we need dedicated **audit logging** when a card is scanned for lookup (even if no exit payment happens yet)?

