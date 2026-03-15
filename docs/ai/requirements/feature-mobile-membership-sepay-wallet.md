---
phase: requirements
title: Requirements & Problem Understanding - Mobile Membership Sepay Gateway & Wallet
description: Clarify requirements for integrating Sepay payment gateway into mobile membership purchase and adding a wallet for stored payment methods and auto-payment.
---

# Requirements & Problem Understanding - Mobile Membership Sepay Gateway & Wallet

## Problem Statement
**What problem are we solving?**

- Current mobile membership purchase flow either lacks a production-ready payment gateway or relies on limited options, making recurring payments and auto-renewal inconvenient.
- Mobile app members who want to pay via Sepay (local gateway) cannot currently do so in a seamless, secure, and integrated way.
- There is no wallet mechanism for securely storing payment methods on the backend to enable auto-payment for membership renewals.

## Goals & Objectives
**What do we want to achieve?**

- Integrate Sepay as a backend payment gateway for mobile app membership purchase flows.
- Provide a wallet concept where a member can register and manage payment methods usable for future and automatic membership payments.
- Enable auto-renewal / auto-payment of memberships using stored payment methods, with clear user consent and controls.
- Ensure the integration is secure, auditable, and resilient (idempotent operations, proper error handling).

**Non-goals (explicitly out of scope)**

- Building a generic payment orchestration layer for all payment providers.
- Implementing advanced loyalty, cashback, or complex financial products beyond membership payments.
- Full-featured financial accounting system (we only record what is needed for membership billing and reconciliation).

## User Stories & Use Cases
**How will users interact with the solution?**

- As a mobile member, I want to pay my membership via Sepay so that I can use my preferred local payment method.
- As a mobile member, I want to save a Sepay-backed payment method to my wallet so that I can reuse it without re-entering details.
- As a mobile member, I want to enable auto-renewal using my stored payment method so that my membership remains active without manual payments.
- As a mobile member, I want to disable auto-renewal at any time so that I stay in control of recurring charges.
- As a mobile member, I want to see my wallet payment methods and their status so that I know what will be charged.
- As an admin or support agent, I want to see the payment and Sepay transaction history for a membership so that I can investigate issues and reconcile payments.

**Key workflows and scenarios**

- One-time membership purchase using Sepay (no wallet, no auto-renewal).
- Membership purchase + create wallet payment method in the same flow.
- Existing member enabling auto-renewal by attaching a stored payment method to their active membership.
- Automatic renewal job/worker charging Sepay using stored payment method when membership is about to expire.
- Handling payment failures (retry, notify user, mark membership as unpaid/expired).

**Edge cases to consider**

- Payment succeeds at Sepay but callback/webhook is delayed or retried.
- Payment initiated but user cancels or closes the app before redirect/confirmation.
- Auto-renewal charge fails (insufficient funds, expired method, provider errors).
- Wallet payment method is removed while it is configured for upcoming auto-renewal.

## Success Criteria
**How will we know when we're done?**

- Mobile members can complete membership purchase using Sepay in production and see updated membership status in the app.
- Members can create at least one stored payment method in their wallet and use it for subsequent membership payments.
- Auto-renewal can be enabled/disabled per membership, and successful auto-payments extend membership validity without manual user action.
- All payment attempts and outcomes are logged with Sepay transaction references for audit and support.
- No plaintext sensitive payment data is stored in our systems; only tokens or identifiers from Sepay are persisted.
- The default SePay payment method used for membership checkout (e.g. QR vs card) is configurable via runtime config so operators can change it without code deployment.

## Constraints & Assumptions
**What limitations do we need to work within?**

- We assume Sepay provides a server-side API suitable for backend integration (create payment, check status, webhooks, tokens).
- We assume PCI-sensitive data is handled by Sepay; our system only stores non-sensitive tokens and metadata.
- Existing mobile membership domain models will be reused/extended rather than replaced.
- Network reliability and Sepay uptime may be imperfect; we must design for retries and idempotency.

## Questions & Open Items
**What do we still need to clarify?**

- Exact Sepay API capabilities (one-time vs tokenized payments, support for recurring payments, available webhooks).
- Regulatory/compliance requirements for storing payment method references and enabling auto-renewal in the target region.
- Final UX flows in the mobile app for enabling/disabling auto-renewal and managing wallet methods.
- Reconciliation requirements from finance/accounting (what fields are needed for reports).

