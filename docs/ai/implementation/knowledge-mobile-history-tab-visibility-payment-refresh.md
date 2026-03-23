# Knowledge: Mobile History tab visibility & post-payment UI refresh

## Overview

The Expo Router **History** tab (`app/(tabs)/history.tsx`) lists parking sessions. Whether the tab appears in the bottom navigator is decided in **`app/(tabs)/_layout.tsx`**, using **`useAuth()`** `user` as the single source of truth. After membership checkout, **`app/membership/payment-return.tsx`** verifies SePay payment and must refresh the user profile so membership-driven UI (including the History tab) updates.

**Language / stack:** TypeScript, React Native, Expo Router.

### Product rule

**History is for anyone who has purchased membership at least once.** While membership is active, `membership_plan.status === 'yes'` is enough to show the tab. After **expiry**, that flag may clear before or without updating other fields, but the user **keeps their RFID** — a non-empty `rfid_cards` list is the durable signal that they were in the membership program, so History stays available.

**Invariant:** RFID is **not** issued without membership; therefore “has at least one RFID” is equivalent to “has been through the membership program” for History eligibility.

## Implementation Details

### History tab visibility (`app/(tabs)/_layout.tsx`)

- **Previous behavior:** The tab used **AND** logic: `membership_plan.status === 'yes'` **and** `rfid_cards.length > 0`. Users with active membership but **no RFID card** never saw History — which looked like “UI not updating” after payment.
- **Current behavior:** **OR** logic aligned with the product rule above — show History if **`membership_plan.status === 'yes'`** **or** **`rfid_cards` has at least one entry** (typical path for expired members who still hold a card).

### User data refresh (`hooks/useAuth.tsx`)

- User is loaded from SecureStore on startup; **`refreshSession()`** then refreshes tokens and user from the backend.
- **`refreshUser()`** calls **`getCurrentUserWithMembership(user.user_id)`** and updates React state + SecureStore.
- **`refreshUser()`** is also invoked when the app returns to **foreground** (`AppState` → `active`).
- The codebase **does not** refresh user on every tab focus; only startup, token refresh callback, foreground, and explicit calls (e.g. payment flow).

### Payment return (`app/membership/payment-return.tsx`)

- On load, **`verifySepayMembershipPayment(paymentRef)`** is called once per `paymentRef` (guarded by a ref to avoid duplicate verifies).
- After verification, if **`paymentStatus === 'success'`**, the app calls **`refreshUser()`** so membership (and tab visibility) syncs from the API even when the verify payload’s **`membershipStatus`** is briefly out of sync with the user record.
- The “Membership activated” alert still requires **`membershipStatus === 'active'`** in addition to payment success.

### Purchase flow (`app/membership/purchase.tsx`)

- On successful auth session redirect, navigates to **`/membership/payment-return`** with payment query params; does not refresh user itself — verification screen owns refresh.

## Dependencies

| Layer | Dependency |
|--------|------------|
| Tab layout | `expo-router` `Tabs`, `@/hooks/useAuth` |
| Auth / user | `@/api/memberships` `getCurrentUserWithMembership`, `@/api/auth` `refreshSession` |
| Payment verify | `@/api/memberships` `verifySepayMembershipPayment` |
| Types | `SafeUser` in `@/api/auth` (`membership_plan`, `rfid_cards`) |

**Depth 3 (conceptual):** `_layout.tsx` → `useAuth` → `getCurrentUserWithMembership` / SecureStore; `payment-return` → `verifySepayMembershipPayment` → backend; `purchase` → `openAuthSessionAsync` → deep link → `payment-return`.

## Visual Diagrams

```mermaid
flowchart LR
  subgraph tabs["(tabs)/_layout.tsx"]
    U[user from useAuth]
    C{active member OR RFID kept after expiry?}
    H[History tab href]
    U --> C
    C -->|yes| H
    C -->|no| H2[href null - hidden]
  end

  subgraph pay["Payment return"]
    V[verifySepayMembershipPayment]
    R[refreshUser]
    V -->|payment success| R
    R --> U
  end
```

## Additional Insights

- **Symptom:** “After payment, History still hidden” was primarily explained by **AND with RFID**, not by missing navigation.
- **Secondary gap:** Refresh previously ran only when verify returned **`membershipStatus === 'active'`**; if the user row was already updated but verify still reported inactive, the tab could stay stale. Refresh on any **`paymentStatus === 'success'`** addresses that.
- **Invariant:** RFID is only issued with membership, so the OR rule (`status === 'yes'` or `rfid_cards.length > 0`) correctly covers active and expired members without a separate `ever_had_membership` field.

## Metadata

- **Analysis date:** 2025-03-22  
- **Depth:** Tab layout + auth hook + membership payment-return + purchase redirect (3 levels)  
- **Files touched (this change):** `mobile-app/app/(tabs)/_layout.tsx`, `mobile-app/app/membership/payment-return.tsx`, this doc  

## Next Steps

- Consider calling **`refreshUser()`** when leaving **`payment-return`** via “Go to membership” after a **pending** state if the backend updates asynchronously.
