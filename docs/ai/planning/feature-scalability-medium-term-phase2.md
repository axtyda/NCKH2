---
phase: planning
title: Project Planning - Scalability Medium-Term Phase 2
description: Task breakdown for MQTT queue, Lot caching, read replica
---

# Project Planning — Scalability Medium-Term Phase 2

## Milestones
**What are the major checkpoints?**

- [ ] **M1:** MQTT occupancy queue + batch worker implemented and tested
- [ ] **M2:** Lot cache (Redis or in-memory) integrated with resolveLotZoneSlot
- [ ] **M3:** Cache invalidation wired on lot/zone/slot mutations
- [ ] **M4:** Read replica support for read-heavy endpoints
- [ ] **M5:** Config vars, docs, all tests pass

## Task Breakdown

### Task 1: MQTT occupancy queue + batch processing
- [ ] **1.1** Create `mqttOccupancyQueue.js`: in-memory queue, `enqueue(item)`, `drain(callback)`
- [ ] **1.2** Add `reportOccupancyBatch(updates[])` to occupancyService: merge same-slot updates, bulk SlotOccupancyHistory insert, batched Lot updates (or sequential if bulk update complex)
- [ ] **1.3** In mqttService slot handler: call `enqueue` instead of `reportOccupancy` directly; start batch worker (setInterval) that drains queue and calls reportOccupancyBatch
- [ ] **1.4** Config: `OCCUPANCY_BATCH_INTERVAL_MS`, `OCCUPANCY_QUEUE_MAX_SIZE` in .env.example
- [ ] **1.5** Ensure Socket.io emit still happens (batch worker emits slot_occupancy per unique slot; may need to aggregate or emit per update)

**Effort:** 4–6 hours

### Task 2: Lot cache
- [ ] **2.1** Add `ioredis` (or `redis`) to package.json; add `REDIS_URL`, `LOT_CACHE_TTL_SECONDS` to .env.example
- [ ] **2.2** Create `lib/lotCache.js`: `getLot(lot_id)` (Redis get → parse; miss → Lot.findOne → set in Redis → return), `invalidateLot(lot_id)`, `setLot(lot_id, lot)`
- [ ] **2.3** When `REDIS_URL` empty, use in-memory Map with TTL (or no cache)
- [ ] **2.4** Update `lotHelpers.resolveLotZoneSlot` and `resolveLotZone` to use lotCache.getLot instead of Lot.findOne when cache available

**Effort:** 3–4 hours

### Task 3: Cache invalidation
- [ ] **3.1** Audit all lot/zone/slot mutation points: LotController (create, update, delete), ZoneController (create zone, update zone, create slot, update slot, delete slot, layout), OccupancyController (occupancy updates slot in Lot)
- [ ] **3.2** After each mutation that changes lot structure: call `lotCache.invalidateLot(lot_id)` (or invalidate parent lot when zone/slot changes)
- [ ] **3.3** occupancyService reportOccupancy/reportOccupancyBatch: Lot.updateOne changes slot; invalidate lot cache for that lot_id after update

**Effort:** 2–3 hours

### Task 4: Read replica support
- [ ] **4.1** Add `MONGODB_READ_PREFERENCE=secondary` to .env.example
- [ ] **4.2** Create `lib/dbReadPreference.js` or extend mongodb.js: helper to get read options: when `MONGODB_READ_PREFERENCE=secondary`, return `{ readPreference: 'secondaryPreferred' }` (secondaryPreferred = prefer secondary, fallback to primary)
- [ ] **4.3** GuidanceController available-slots, assign-slot, route: use `Lot.findOne(..., { readPreference: 'secondaryPreferred' })` when env set
- [ ] **4.4** KioskController available-slots: same
- [ ] **4.5** ZoneController getSlots, getZoneById (read-only): same
- [ ] **4.6** Do NOT use secondary for: SessionController, OccupancyController, payment, device pairing, any write path

**Effort:** 2–3 hours

### Task 5: Documentation and config
- [ ] **5.1** Update knowledge-iot-devices-mqtt.md with queue + batch behavior
- [ ] **5.2** Document lot cache, invalidation, Redis requirement for production
- [ ] **5.3** Document read replica: requires replica set, which endpoints use it
- [ ] **5.4** Update knowledge-top-level-features.md

**Effort:** 1 hour

## Dependencies
**What needs to happen in what order?**

- Task 1 (queue) and Task 2 (cache) can be done in parallel
- Task 3 depends on Task 2
- Task 4 is independent of 1–3
- Task 5 after 1–4

## Implementation Order

| Order | Task | Rationale |
|-------|------|-----------|
| 1 | Task 1 (MQTT queue) | Highest impact on write load |
| 2 | Task 2 (Lot cache) | Reduces read load |
| 3 | Task 3 (invalidation) | Required for cache correctness |
| 4 | Task 4 (read replica) | Additional read scaling |
| 5 | Task 5 (docs) | Finalize |

## Timeline & Estimates

| Phase | Effort |
|-------|--------|
| Task 1 | 4–6 h |
| Task 2 | 3–4 h |
| Task 3 | 2–3 h |
| Task 4 | 2–3 h |
| Task 5 | 1 h |
| **Total** | **12–17 h** |

## Risks & Mitigation

| Risk | Mitigation |
|------|-------------|
| Batch adds latency | Configurable interval; 500 ms acceptable for dashboard |
| Redis dependency | Optional; in-memory fallback; document as recommended for prod |
| Cache stale after mutation | Comprehensive invalidation; test invalidation paths |
| Replica lag on reads | Use secondaryPreferred; eventual consistency acceptable |

## Resources Needed

- Redis (optional; for cache)
- MongoDB replica set (for read replica; optional)
- `ioredis` or `redis` package
