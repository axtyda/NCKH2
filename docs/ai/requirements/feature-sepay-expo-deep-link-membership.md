---
phase: requirements
title: Requirements & Problem Understanding
description: Clarify the problem space, gather requirements, and define success criteria
---

# Requirements & Problem Understanding

## Problem Statement

**What problem are we solving?**

- Membership purchase currently leaves the mobile app for Sepay payment and does not reliably return to the same app context.
- Mobile users can finish payment but may not receive immediate confirmation in-app, creating uncertainty and support overhead.
- Today, users rely on manual refresh or delayed backend checks instead of a deterministic return + success notification flow.

## Goals & Objectives

**What do we want to achieve?**

- Primary goals
  - Support deep-link return from Sepay back into the Expo mobile app through Expo proxy-compatible redirect URLs.
  - Show immediate user feedback (popup/modal/toast) when membership purchase is confirmed successful.
  - Ensure the returned user lands in the correct app context (membership flow) with accurate purchase status.
- Secondary goals
  - Improve conversion confidence by reducing post-payment ambiguity.
  - Standardize redirect parameters and status handling for future payment methods.
- Non-goals (what's explicitly out of scope)
  - Changing or redesigning the existing "Confirm & pay" initiation URL generation flow when current behavior is already correct.
  - Replacing Sepay provider or redesigning full payment UI.
  - Building a new subscription entitlement system from scratch.
  - Web-only redirect UX changes outside shared backend redirect logic.

## User Stories & Use Cases

**How will users interact with the solution?**

- As a mobile user, I want to pay for membership via Sepay and automatically return to the app so I can continue without manual navigation.
- As a mobile user, I want to see a clear success popup after payment so I know my membership is active.
- As a support/admin stakeholder, I want reliable payment return-state handling so fewer users report "paid but not updated" issues.
- Key workflows and scenarios
  - User initiates membership purchase in mobile app -> backend creates Sepay payment URL with Expo-proxy return target -> user pays -> Sepay redirects -> app opens deep link -> app validates/refreshes membership -> success popup shown.
  - User returns with pending/failed/cancelled payment status -> app shows appropriate message and retry option.
- Edge cases to consider
  - User closes app before redirect and opens later via deep link.
  - Redirect happens but network is unavailable during status sync.
  - Duplicate callbacks/deep links (user taps link twice).
  - Payment success at provider but delayed webhook processing in backend.

## Success Criteria

**How will we know when we're done?**

- Measurable outcomes
  - >= 99% of successful Sepay mobile transactions return users into app via deep link without manual intervention.
  - Return-rate metric is measured from backend/mobile analytics events (`payment_redirect_received` and `membership_verify_success`) on a weekly rolling window.
  - Membership status reflects success in-app within acceptable SLA (target <= 10 seconds after return for normal conditions).
- Acceptance criteria
  - Backend generates valid Expo-proxy-compatible return URL for Sepay transactions.
  - Mobile app route handles deep link payload and maps payment status correctly.
  - App first shows a processing modal/toast/popup while waiting for server-side verification.
  - On confirmed success, app shows a success popup, updates membership UI/state, and navigates to membership screen after popup dismiss.
  - On non-success statuses, app shows explicit failure/pending message without false-positive activation.
  - Idempotent handling prevents duplicate success notifications for one transaction.
- Performance benchmarks (if applicable)
  - Deep link handling and state refresh should complete quickly enough to keep perceived UI response under ~2 seconds after app foreground (excluding external API latency).

## Constraints & Assumptions

**What limitations do we need to work within?**

- Technical constraints
  - Existing initiation flow that creates Sepay checkout URL should remain unchanged unless a blocking defect is found.
  - Must use existing Expo deep linking and proxy constraints for development/preview environments.
  - Must integrate with current Sepay adapter/backend membership purchase flow.
  - Must remain compatible with current auth/session handling in mobile app and backend.
- Business constraints
  - Membership activation correctness has priority over optimistic UI.
  - User messaging should be clear for success/failure/pending to reduce disputes.
- Time/budget constraints
  - Target incremental change with minimal disruption to existing payment pipeline.
- Assumptions we're making
  - Sepay supports redirect return URL parameters needed by this flow.
  - Backend can verify final payment state (webhook and/or status API) before confirming success.
  - Mobile app already has or can add a route dedicated to payment return handling.
  - If provider status remains pending, users can manually report the issue from the processing UI and support can validate transaction state.

## Questions & Open Items

**What do we still need to clarify?**

- Deep-link pattern for production is still undecided (universal link vs app scheme). Development should use Expo proxy.
- Exact Sepay redirect query params (transaction id, status, signature) need confirmation from Sepay adapter/API contract and existing membership purchase implementation details.
- Confirm the support workflow for manual user reporting from processing state (required fields and contact path).

