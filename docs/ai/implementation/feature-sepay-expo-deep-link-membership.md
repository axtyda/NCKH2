---
phase: implementation
title: Implementation Guide
description: Technical implementation notes, patterns, and code guidelines
---

# Implementation Guide

## Development Setup
**How do we get started?**

- Prerequisites and dependencies
  - Backend and mobile app dependencies installed.
  - Sepay credentials configured in backend environment variables.
  - Expo app configured for deep linking and proxy handling.
- Environment setup steps
  - Configure redirect base URLs per environment (dev/staging/prod).
  - Ensure backend verification endpoint is reachable from mobile client.
  - Enable/verify webhook endpoint for Sepay callbacks.
- Configuration needed
  - Canonical deep link route path in mobile app for payment return.
  - Backend config for constructing `return_url`.
  - Backend env `MOBILE_APP_DEEP_LINK_BASE` (or `EXPO_DEEP_LINK_BASE`) for `/sepay/result` to redirect from browser back to app route.

## Code Structure
**How is the code organized?**

- Directory structure
  - Backend: payment adapter/service/controller modules.
  - Mobile: membership purchase screen, deep-link return handler, popup/notification component.
- Module organization
  - Keep Sepay-specific mapping in adapter layer.
  - Keep transaction verification and entitlement updates in service layer.
  - Keep UI side effects (popup/navigation) in the deep-link handling flow.
- Naming conventions
  - Use explicit names like `transactionRef`, `paymentStatus`, `membershipStatus`, `returnUrl`.

## Implementation Notes
**Key technical details to remember:**

### Core Features
- Feature 1: Keep current Sepay initiation path unchanged (do not modify "Confirm & pay" URL generation behavior).
- Feature 2: On deep link open, call backend verification endpoint and map canonical status to UI states.
- Feature 3: Show processing first, then success popup only when backend confirms activation; otherwise show pending/failure messaging and manual-report guidance.

### Patterns & Best Practices
- Design patterns being used
  - Adapter pattern for provider-specific behavior.
  - Idempotent command handling for repeated redirect/webhook events.
- Code style guidelines
  - Keep status mapping in one place; avoid duplicated enums/string literals.
- Common utilities/helpers
  - Shared parser for deep-link params and guard clauses for missing/invalid params.

## Integration Points
**How do pieces connect?**

- API integration details
  - Create-payment endpoint stays unchanged in this feature scope.
  - Verify-payment endpoint: `POST /api/memberships/payments/:paymentId/verify-sepay` returns canonical payment and membership status.
- Database connections
  - Transaction lookup by `transactionRef`.
  - Membership update only on verified success.
- Third-party service setup
  - Sepay return URL registration and webhook configuration.

## Implemented Artifacts
**What has been implemented in code for this feature?**

- Backend
  - Added `MembershipController.verifySepayMembershipPayment` for post-payment verification and idempotent membership activation response.
  - Added route `POST /api/memberships/payments/:paymentId/verify-sepay`.
  - Added public return page `GET /sepay/result` that redirects from in-app browser to app deep-link route.
  - Added structured verification logs (`request_id`, `payment_id`, `payment_status`, `membership_status`).
- Mobile
  - Updated purchase flow to use `WebBrowser.openAuthSessionAsync` with deep-link return URL.
  - Added return screen route: `mobile-app/app/membership/payment-return.tsx`.
  - Added API helper `verifySepayMembershipPayment(paymentId)` in `mobile-app/api/memberships.ts`.
  - Added client telemetry events: `payment_redirect_received`, `membership_verify_success`.

## Error Handling
**How do we handle failures?**

- Error handling strategy
  - Missing/invalid deep-link params -> show recoverable error with retry/reopen purchase flow.
  - Pending payment -> show processing state with periodic re-check option.
- Logging approach
  - Log transaction reference lifecycle across redirect return, verify, and webhook events (without altering existing create/initiation logs).
- Retry/fallback mechanisms
  - Manual retry button in app for pending/temporary failure verification calls.

## Performance Considerations
**How do we keep it fast?**

- Optimization strategies
  - Minimize deep-link handler work before rendering immediate feedback state.
- Caching approach
  - Avoid aggressive caching for payment verification responses (freshness > cache hit).
- Query optimization
  - Index transaction identifiers used for verification.
- Resource management
  - Debounce duplicate verify calls for same `transactionRef`.

## Security Notes
**What security measures are in place?**

- Authentication/authorization
  - Require authenticated user for create/verify calls and validate transaction ownership.
- Input validation
  - Validate deep-link query params and whitelist accepted statuses/providers.
- Data encryption
  - Use HTTPS for all callback/verification communication.
- Secrets management
  - Keep Sepay keys in environment variables, never in client code.

