---
phase: testing
title: Testing Strategy - Scalability Medium-Term Phase 2
description: Tests for MQTT queue, Lot cache, read replica
---

# Testing Strategy — Scalability Medium-Term Phase 2

## Test Coverage Goals
- MQTT queue enqueue and batch drain
- reportOccupancyBatch merges same-slot updates correctly
- Lot cache get/hit/miss, invalidation
- Read preference applied to read-heavy endpoints when env set
- No regression in occupancy, guidance, kiosk flows

## Unit Tests

### mqttOccupancyQueue
- [ ] enqueue adds item to queue
- [ ] drain processes batch and clears queue
- [ ] Same-slot updates deduped (latest wins)
- [ ] Queue respects MAX_QUEUE_SIZE

### reportOccupancyBatch
- [ ] Batch of 3 updates → 3 history records + Lot slot updates
- [ ] Two updates for same slot → 1 final state (latest)
- [ ] Emits slot_occupancy for each unique slot

### lotCache
- [ ] getLot: cache miss → fetches from DB, stores in cache
- [ ] getLot: cache hit → returns cached, no DB call
- [ ] invalidateLot: next getLot misses, fetches from DB
- [ ] REDIS_URL empty: in-memory cache works

### dbReadPreference
- [ ] MONGODB_READ_PREFERENCE=secondary → getReadOptions returns secondaryPreferred
- [ ] Unset → returns empty or primary

## Integration Tests

### MQTT + queue + batch
- [ ] Publish 5 occupancy messages rapidly → verify batched processing (e.g. 1–2 Lot updates or grouped)
- [ ] Slot status correct after batch
- [ ] slot_occupancy events emitted (room-scoped from Phase 1)

### Lot cache
- [ ] First request for lot → DB hit; second request → cache hit (mock or spy Lot.findOne)
- [ ] After zone update, next request → cache miss, fresh data

### Cache invalidation
- [ ] Create slot → invalidate lot → guidance available-slots returns new slot
- [ ] Report occupancy → Lot updated → cache invalidated

### Read replica
- [ ] With MONGODB_READ_PREFERENCE=secondary and replica set: GuidanceController uses secondary (check query options or use a read-only test)
- [ ] SessionController entry still uses primary (no readPreference)

## Test Data
- Test lot, zones, slots from fixtures
- Mock Redis for unit tests or use real Redis in integration (optional)

## Manual Testing
- [ ] Redis up: verify cache hits in logs or metrics
- [ ] Redis down: verify fallback, no crash
- [ ] High MQTT load: verify batch reduces DB writes
- [ ] Replica set: verify read preference in MongoDB profiler or slow query log

## Performance Testing
- [ ] 200 occupancy messages in 1s → batch processes; DB write count << 200
- [ ] Repeated guidance requests → cache hit rate measurable
