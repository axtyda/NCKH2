---
phase: implementation
title: Mobile Membership Sepay — UX, Auth, and History Tab
description: Implementation notes for Sepay membership checkout copy, webhook idempotency, token/session behaviour, and History tab visibility.
---

# Implementation Notes — Mobile Membership Sepay UX, Auth, and History Tab

This document records changes made to fix UX bugs and align token/user behaviour with the intended design. Related planning: `docs/ai/planning/feature-mobile-membership-sepay-wallet.md`.

---

## 1. SePay checkout: session vs membership

**Problem:** Membership purchase was using the same checkout init as parking sessions: description "Parking session XXXXX" and `custom_data.session_id`, so the gateway and logs looked like a session payment.

**Solution:**

- **Backend — SepayAdapter** (`backend/services/payments/SepayAdapter.js`):
  - `buildCheckoutFormFields` and `getCheckoutRedirectUrl` accept optional `orderDescription` and `customData`.
  - Session (default): `order_description = "Parking session {sessionId}"`, `custom_data = { session_id, notify_url, env }`.
  - Membership: caller passes e.g. `orderDescription: "Membership: {plan name}"`, `customData: { payment_id, payment_type: "membership", membership_plan_id }`.

- **Backend — SepayMembershipService** (`backend/services/SepayMembershipService.js`):
  - When building the redirect URL, passes membership-specific `orderDescription` and `customData` to the adapter.
  - **Payment method**: Reads `membership_payment_method` from config service (immediate effect); allowed values are gateway methods only (`card`, `qr`, `nfc`, `visa`, `local_bank`). Default `qr`; invalid or unset falls back to `qr`. Env: `MEMBERSHIP_PAYMENT_METHOD`.

- **Backend — paymentRoutes** (`backend/routes/paymentRoutes.js`):
  - GET `/sepay/checkout/:id` and POST `/sepay/checkout-proxy`: when `:id` resolves to a Payment (not a Session), we build form fields with membership description and custom_data (and load payment’s membership for the plan name).

**Files:** `SepayAdapter.js`, `SepayMembershipService.js`, `paymentRoutes.js`.

---

## 2. Webhook: out-of-order membership updates

**Problem:** If two membership payment webhooks arrived out of order (e.g. plan 2 then plan 1), the later one could overwrite the user’s plan with the older purchase, so the “active” plan appeared one step behind.

**Solution:** In the SePay webhook handler (`paymentRoutes.js`), before applying a membership update we check: if the user already has an active membership (different plan) and this payment’s `createdAt` is before the current plan’s `start_date`, we skip the membership update and return 200 (payment is still marked succeeded). So an older payment’s webhook does not overwrite a newer plan.

**File:** `backend/routes/paymentRoutes.js` (webhook branch for membership Payment).

---

## 3. Token and session behaviour (mobile)

**Requirements:**

- Auto logout after prolonged inactivity (e.g. 1 week) without opening the app.
- Refresh the active token when the user regularly opens the app so they don’t have to re-login.

**Solution:**

- **auth.ts** (`mobile-app/api/auth.ts`):
  - `setTokenRefreshedCallback(cb)`: when refresh succeeds, the callback is invoked so the app can persist new tokens and update last-activity.
  - `refreshSession()`: exchanges refresh token for new access + refresh tokens, updates in-memory tokens, invokes the callback, returns payload. Used on 401 retry in `authorizedFetch` and on app start by AuthProvider. Session is cleared only on 401 from refresh; other errors (e.g. network) do not log the user out.

- **useAuth.tsx** (`mobile-app/hooks/useAuth.tsx`):
  - **Inactivity:** We store `auth_last_activity_at` in SecureStore. On load, if `last_activity_at` is present and older than 7 days (`INACTIVITY_DAYS`), we clear all auth keys and return null (user must re-login). `last_activity_at` is set on login, register, and whenever tokens are refreshed (in the tokenRefreshedCallback).
  - **When user data is requested:** User data is the single source of truth for UI. It is requested: (1) on app start via `refreshSession()` (backend returns user in refresh response); (2) when app returns to foreground (AppState `'active'` → `refreshUser()` → GET `/users/:id`). We do not refresh on every tab or screen focus.
  - Refreshed tokens are persisted in the tokenRefreshedCallback (tokens, user, last_activity_at written to SecureStore and state updated).

**Files:** `mobile-app/api/auth.ts`, `mobile-app/hooks/useAuth.tsx`.

---

## 4. Membership overview: avoid duplicate GET /users/:id

**Problem:** Membership overview was sending many GET `/users/:id` requests (useFocusEffect + refreshUser caused re-runs when refreshUser identity changed, and the screen also called getCurrentUserWithMembership in useEffect).

**Solution:** Overview derives `membershipPlan` from `user` in auth context (no extra GET `/users/:id`). It only calls `getMembershipPlans()` to resolve the plan name for display. User is updated on app start and app foreground, so the overview reflects that data.

**File:** `mobile-app/app/membership/overview.tsx`.

---

## 5. History tab visibility

**Problem:** History tab stayed disabled for users with `membership_plan.status === 'yes'` because the condition also required `rfid_cards.length > 0`.

**Intended design:** History tab is available for users who have bought membership once. `rfid_cards` is a fallback so History stays available when membership is expired.

**Solution:** In the tab layout (`mobile-app/app/(tabs)/_layout.tsx`), `hasMembership` is now: `(membership_plan exists and status === 'yes') OR (rfid_cards.length > 0)`. So the tab is enabled for active membership (no RFID required) or when the user has at least one RFID card (e.g. expired membership).

**File:** `mobile-app/app/(tabs)/_layout.tsx`.

---

## 6. Summary of file-level documentation added

| File | Documentation added |
|------|---------------------|
| `backend/services/payments/SepayAdapter.js` | File header: session vs membership checkout (orderDescription, customData). |
| `backend/services/SepayMembershipService.js` | File header: membership-specific checkout copy. |
| `backend/routes/paymentRoutes.js` | File header: checkout supports session + membership; webhook out-of-order protection. |
| `mobile-app/api/auth.ts` | File header: token refresh callback, refreshSession usage, logout only on 401. |
| `mobile-app/hooks/useAuth.tsx` | File header: inactivity window, when user data is requested, UI driven by that data. |
| `mobile-app/app/(tabs)/_layout.tsx` | File header: History tab visibility (membership once or rfid_cards fallback). |
| `mobile-app/app/membership/overview.tsx` | Inline: derive membership from user; no extra GET /users/:id. |
