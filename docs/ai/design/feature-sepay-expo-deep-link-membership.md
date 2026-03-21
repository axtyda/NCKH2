---
phase: design
title: System Design & Architecture
description: Define the technical architecture, components, and data models
---

# System Design & Architecture

## Architecture Overview
**What is the high-level system structure?**

- Include a mermaid diagram that captures the main components and their relationships. Example:
  ```mermaid
  sequenceDiagram
    participant App as Expo Mobile App
    participant API as Backend API
    participant Sepay as Sepay Gateway
    participant WH as Sepay Webhook

    App->>API: Create membership payment intent
    API->>Sepay: Create payment URL (returnUrl=expo proxy deep link)
    API-->>App: paymentUrl + transactionRef
    App->>Sepay: Open payment page
    Sepay-->>App: Redirect via deep link (status/ref)
    App->>API: Verify payment status by ref
    WH->>API: Webhook updates payment final status
    API-->>App: Membership active + payment success
    App-->>App: Show success popup and refresh membership UI
  ```
- Key components and their responsibilities
  - Mobile app payment client: consumes deep link return and renders processing/success/failure feedback.
  - Backend payment controller/service (Sepay adapter): existing initiation remains unchanged; verification and status normalization drive post-payment UX.
  - Backend membership service: updates entitlement state after verified payment.
  - Webhook/status verification path: source of truth for final payment state.
- Technology stack choices and rationale
  - Expo deep linking and Expo proxy for mobile return compatibility across dev/staging.
  - Existing Node.js backend service layer to avoid introducing a new payment orchestration stack.

## Data Models
**What data do we need to manage?**

- Core entities and their relationships
  - `PaymentTransaction`: `transactionRef`, `userId`, `membershipPlanId`, `provider`, `status`, `amount`, `currency`, `createdAt`, `updatedAt`.
  - `MembershipEntitlement`: `userId`, `planId`, `activeFrom`, `activeTo`, `status`, linked from successful transaction.
- Data schemas/structures
  - Deep link payload normalized in app route: `{ transactionRef, providerStatus, provider, source }`.
  - Backend verification response: `{ transactionRef, paymentStatus, membershipStatus, activatedAt, message }`.
- Data flow between components
  - App receives provider redirect params -> converts to verification request -> backend maps provider-specific status to internal canonical status (`success|pending|failed|cancelled`) -> app updates UI.

## API Design
**How do components communicate?**

- External APIs (if applicable)
  - Sepay create payment request includes `return_url` pointing to Expo proxy deep link endpoint.
  - Sepay webhook callback updates transaction status asynchronously.
- Internal interfaces
  - Existing create-payment endpoint remains unchanged in this feature scope.
  - Payment verification endpoint returns canonical status and membership activation state.
  - Pending/manual-report interface: when verification remains `pending`, app can submit a customer support report payload with `transactionRef`, `userId`, and client diagnostic metadata.
- Request/response formats
  - Create payment response should include `paymentUrl`, `transactionRef`, and optional `expiresAt`.
  - Verify status response should include `paymentStatus`, `membershipStatus`, and user-facing message key.
- Authentication/authorization approach
  - Create/verify endpoints require authenticated user context.
  - Verification confirms the requesting user owns `transactionRef`.

## Component Breakdown
**What are the major building blocks?**

- Frontend components (if applicable)
  - Membership purchase screen: triggers purchase.
  - Payment return/deep-link handler route: parses params and coordinates verification.
  - Feedback popup component: success/failure/pending visual state; on success dismiss, navigate to membership screen.
- Backend services/modules
  - `SepayAdapter` initiation path is unchanged; only post-payment status normalization/verification behavior is in scope.
  - Payment controller/service update for idempotent verification response contract.
  - Membership update path triggered only on verified success.
- Database/storage layer
  - No new primary tables expected if transaction tracking exists; otherwise add minimal persistent transaction record fields.
- Third-party integrations
  - Sepay redirect URL and webhook reliability constraints handled with fallback status polling.

## Design Decisions
**Why did we choose this approach?**

- Key architectural decisions and trade-offs
  - Use server-verified status before "success" popup to avoid false positives from redirect-only status.
  - Keep provider-specific logic in backend adapter; app consumes canonical status contract.
  - Use idempotent transaction verification so repeated deep link events do not duplicate activation.
- Alternatives considered
  - Client-only status decision from redirect query params (rejected: lower integrity).
  - Polling-only without deep-link handling (rejected: weaker UX).
- Patterns and principles applied
  - Separation of concerns (provider adapter vs app UI).
  - Defensive, eventually consistent payment state handling.

## Non-Functional Requirements
**How should the system perform?**

- Performance targets
  - Verification endpoint should typically respond within 1-2 seconds under normal load.
- Scalability considerations
  - Idempotent updates and transaction indexing by `transactionRef` support concurrent callbacks/returns.
- Security requirements
  - Validate and sanitize deep link query parameters.
  - Enforce ownership checks for transaction verification.
  - Verify webhook signatures where supported by Sepay.
- Reliability/availability needs
  - If webhook is delayed, verification endpoint can return pending with processing-state guidance and manual customer-report fallback.
  - Graceful fallback UI for intermittent network issues.

## Open Design Dependencies
**What design dependencies remain unresolved before implementation hardening?**

- Production deep-link pattern is pending final decision (`universal link` vs app scheme); development environments use Expo proxy.
- Final Sepay redirect parameter contract (transaction id, status, signature field names) must be confirmed against implemented adapter/API behavior.
- Manual-report support workflow details (required payload fields, destination channel, SLA ownership) should be finalized with support operations.

