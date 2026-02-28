---
phase: requirements
title: Requirements & Problem Understanding
description: Define what admin actions are audited and implement server-side system log creation
feature: system-log-audit
---

# Requirements: System Log Audit (Server-Side)

## Problem Statement
**What problem are we solving?**

- The SystemLog collection and API exist, but **no policy defines which actions are worth logging**. The schema allows any `action.target` (e.g. user, lot); comments give only examples.
- **Logging is client-driven**: nothing in the backend creates system log entries when admins perform CRUD. Entries appear only if the frontend (or another client) calls `POST /SystemLog/createSystemLog`. This leads to inconsistent or missing audit trails and depends on every client implementing the same policy.
- Operations and security reviewers cannot rely on a complete audit trail of who changed what, when, and from where.

**Who is affected?** Operations managers, security/compliance, and developers integrating new clients (who would otherwise have to duplicate logging logic).

**Current situation:** Admins can perform create/update/delete on users, lots, zones, slots, devices, admins, memberships, config, and session overrides; none of these mutations automatically produce a SystemLog entry.

**Current workaround:** The frontend (or other clients) must call `POST /SystemLog/createSystemLog` after each admin action; policy and implementation vary per client, leading to gaps.

## Goals & Objectives
**What do we want to achieve?**

- **Primary:** Define a clear set of admin actions that must be audited (targets and action types) and implement **server-side** creation of system log entries when those actions succeed.
- **Primary:** Ensure every such mutation records `admin_id` (from JWT) and `ip` (from request) so the trail is trustworthy and consistent.
- **Secondary:** Document the policy (what is logged, payload shape, redaction rules) so future features can follow it.
- **Non-goals:** We are not changing who can read/update/delete existing logs (admin-only remains). We are not adding a separate application log (stdout/logger.js) for audit; we are only populating the existing SystemLog (MongoDB) automatically on the server. We are not auditing read-only access to sensitive data.

## User Stories & Use Cases
**How will users interact with the solution?**

- As an **operations manager**, I want every admin create/update/delete on users, lots, zones, slots, devices, admins, membership plans, config, and session overrides to be recorded in the system log with who did it and from which IP, so that I can review and investigate changes.
- As a **developer**, I want the backend to write audit entries so that any client (web UI, Postman, scripts) gets the same audit trail without having to call a separate log API.
- As a **security reviewer**, I want old/new values (where appropriate) to be logged without sensitive data (e.g. no passwords, no tokens) so that I can see what changed without exposing secrets.

**Key workflows:** Admin performs CRUD via any authenticated client → backend handler succeeds → backend creates one SystemLog document (type, target, oldValue, newValue, admin_id, ip) → client receives normal response. No extra round-trip from client to create the log.

**Edge cases:** Log creation failure should not fail the main operation (audit is best-effort; log error and continue). Idempotent or no-op updates may still produce a log entry for consistency (optional; can be refined in design).

## Success Criteria
**How will we know when we're done?**

- A written policy lists exactly which **targets** are audited (e.g. user, lot, zone, slot, device, admin, membership, config, session) and for which **action types** (create, update, delete).
- For each admin mutation that falls under that policy, the server creates a SystemLog entry after success, with `admin_id` from `req.user` and `ip` from the request.
- Audit write failures do not cause the main operation to fail or return 5xx.
- oldValue/newValue follow agreed rules (e.g. no passwords; minimal identity for deletes).
- At least one controller (e.g. User or Lot) is wired as the pattern; remaining in-scope controllers are either wired or explicitly deferred with a ticket.
- Existing SystemLog API (create/get/update/delete) continues to work; existing tests that depend on it still pass.

## Constraints & Assumptions
**What limitations do we need to work within?**

- **Technical:** Reuse existing SystemLog model and collection; no schema change required for minimal implementation (optional: add enum for `action.target`). Audit writes must be non-blocking for the main response (fire-and-forget or await in try/catch and swallow log-only errors).
- **Business:** Only admin-initiated mutations are in scope; kiosk or user-initiated actions are out of scope for this feature.
- **Time/budget:** None specified; phased rollout (one controller first, then remaining) is acceptable.
- **Assumptions:** JWT is in place and `req.user` (admin_id, role) and `req.ip` are available on admin routes. SystemLog routes remain admin-only. Route authorization: user create/update/delete, lot create/update/delete, device create/update/delete/pair use `requireAdmin`; grantMembership, assignRfid are admin-only.

## Questions & Open Items
**What do we still need to clarify?**

- Whether to add an enum for `action.target` in the schema (recommended for consistency and querying) or keep it free-form.
- Whether config changes should be audited in this same SystemLog or in a separate config-audit store (recommendation: same SystemLog with target `config`).
- Retention and indexing policy for SystemLog (e.g. TTL, indexes for list-by-target or by admin_id) — can be deferred to a follow-up.
