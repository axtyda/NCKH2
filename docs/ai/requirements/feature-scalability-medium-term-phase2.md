---
phase: requirements
title: Requirements & Problem Understanding - Scalability Medium-Term Phase 2
description: MQTT queue + batch occupancy, Lot/slot caching, read replica support for higher IoT and read traffic
---

# Requirements & Problem Understanding — Scalability Medium-Term Phase 2

## Problem Statement
**What problem are we solving?**

- **MQTT processing bottleneck:** Each occupancy MQTT message is processed synchronously in `handleMessage`: `reportOccupancy` does a DB round-trip (Lot.findOne via resolveLotZoneSlot, SlotOccupancyHistory insert, Lot.updateOne) for every single message. At 200+ sensors and moderate change rate, the main event loop can lag and messages queue up in MQTT.
- **Repeated Lot reads:** `resolveLotZoneSlot` loads the full Lot from MongoDB on every occupancy report, REST occupancy call, device pairing, and session operations. High-traffic paths (occupancy from many sensors, guidance available-slots, kiosk available-slots) repeatedly hit the primary for the same Lot documents.
- **Read load on primary:** Guidance, kiosks, and slot availability endpoints are read-heavy. All reads go to the MongoDB primary. As traffic grows, primary CPU and I/O become a bottleneck; writes (sessions, occupancy) compete with reads.

**Who is affected?**
- **Operators and drivers** — slower slot updates, delayed guidance when system is under load
- **Backend** — event loop blocking, MongoDB connection pool pressure
- **OPS** — primary DB saturation; cannot scale reads without adding replicas

**Current situation**
- MQTT messages processed one-by-one; each triggers full occupancy flow
- No caching; every `resolveLotZoneSlot` and `Lot.findOne` hits MongoDB
- Single MongoDB connection string; no read preference; all traffic to primary

## Goals & Objectives
**What do we want to achieve?**

- **Primary goals**
  - **MQTT queue + batch processing:** Decouple MQTT ingestion from occupancy processing. Incoming occupancy messages go to an internal queue; a worker drains the queue at intervals (e.g. 500 ms) and applies batched updates (fewer DB round-trips).
  - **Lot/slot caching:** Cache Lot documents (or lot_id → lot) in Redis with TTL. `resolveLotZoneSlot` and Lot-heavy read paths check cache first; invalidate on lot/zone/slot mutations.
  - **Read replica support:** For read-heavy endpoints (guidance available-slots, kiosk available-slots, slot lists), use `readPreference: 'secondary'` when a replica set exists. Writes and critical reads (e.g. session entry) stay on primary.
- **Secondary goals**
  - Configurable batch interval and cache TTL
  - Graceful degradation when Redis is unavailable (fallback to direct DB)
- **Non-goals (out of scope)**
  - Horizontal scaling of Node instances (multi-app + load balancer)
  - Socket.io Redis adapter
  - Full event sourcing or CQRS

## User Stories & Use Cases
**How will users interact with the solution?**

- As an **operator**, I want occupancy updates to remain responsive even when many sensors report at once so that the dashboard stays accurate.
- As a **driver using a kiosk**, I want available slots to load quickly during peak hours so that I can park without delay.
- As a **system administrator**, I want read traffic distributed to secondaries so that the primary DB handles writes and critical reads efficiently.

**Key workflows**
- MQTT: 50 occupancy messages arrive within 200 ms → queued → worker batches and processes in 1–2 Lot updates + bulk SlotOccupancyHistory inserts (instead of 50 separate flows).
- Guidance/kiosk: First request for lot L1 loads Lot from DB, caches in Redis. Subsequent requests (within TTL) use cache. Lot/zone/slot update invalidates cache.
- Read replica: GuidanceController and KioskController available-slots use secondary read when replica set detected; SessionController entry uses primary.

**Edge cases**
- Redis down → Lot cache misses; fallback to MongoDB for every request (no cache).
- Single-node MongoDB (no replica set) → readPreference has no effect; all reads go to single node (existing behavior).
- Batch worker backlog → queue grows; consider backpressure or dropping oldest if queue exceeds limit (document limit).

## Success Criteria
**How will we know when we're done?**

- MQTT occupancy messages are enqueued; a worker processes them in batches (configurable interval); DB write count for occupancy drops (e.g. 50 messages → 5–10 writes instead of 50).
- Lot cache hit rate is measurable; `resolveLotZoneSlot` and Lot-heavy paths check cache before DB when Redis is configured.
- Read-heavy endpoints use secondary when `MONGODB_URI` points to replica set and `MONGODB_READ_PREFERENCE=secondary` (or similar) is set.
- All tests pass; no regression in occupancy, guidance, kiosk, or session flows.

## Constraints & Assumptions
**What limitations do we need to work within?**

- **Technical:** Redis is an optional dependency; system must run without Redis (cache disabled, direct DB).
- **MongoDB:** Read replica requires replica set; standalone will ignore readPreference.
- **Assumptions:** Batch processing may introduce small latency (up to batch interval) for occupancy updates; acceptable for dashboard use case.

## Questions & Open Items
**What do we still need to clarify?**

- **Queue implementation:** In-memory queue (simpler, lost on restart) vs. Redis/Bull (persistent, survives restart, multi-instance ready)?
- **Cache invalidation:** Invalidate on any lot/zone/slot mutation; which routes trigger invalidation?
- **Read replica:** Which endpoints explicitly use secondary? Guidance, Kiosk available-slots, slot lists; exclude session entry, payment, occupancy write path.
