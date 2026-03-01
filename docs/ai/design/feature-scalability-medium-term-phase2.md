---
phase: design
title: System Design - Scalability Medium-Term Phase 2
description: MQTT queue + batch occupancy, Lot caching, read replica support
---

# System Design — Scalability Medium-Term Phase 2

## Architecture Overview

```mermaid
flowchart TB
  subgraph MQTT[MQTT]
    B[(Broker)]
  end

  subgraph Backend[Backend]
    MQ[mqttService]
    Q[(Occupancy Queue)]
    W[Batch Worker]
    OS[occupancyService]
    LC[lotCache]
    DB[(MongoDB Primary)]
    RS[(MongoDB Secondary)]
  end

  subgraph Redis[Optional]
    R[(Redis)]
  end

  B -->|occupancy messages| MQ
  MQ -->|enqueue| Q
  W -->|drain every N ms| Q
  W -->|resolveLotZoneSlot with cache| LC
  LC -->|hit| R
  LC -->|miss| DB
  W -->|reportOccupancyBatch| DB
  MQ -.->|device status, gates| DB

  subgraph ReadHeavy[Read-Heavy Paths]
    G[GuidanceController]
    K[KioskController]
    Z[ZoneController]
  end

  G -->|readPreference: secondary| RS
  K -->|readPreference: secondary| RS
  Z -->|some reads| RS
  LC -->|cache miss| DB
```

## Data Models

### Occupancy Queue (in-memory or Redis)

Queue item shape:
```javascript
{ lot_id, zone_id, slot_id, status, detector_id, sensor_id, detection_confidence, session_id, enqueued_at }
```

- **In-memory:** Array or ring buffer; max size configurable; lost on restart.
- **Redis (optional):** List or Bull queue; persistent; supports multi-instance later.

### Lot Cache (Redis)

- **Key:** `lot:{lot_id}`
- **Value:** JSON-serialized Lot document (lean)
- **TTL:** Configurable (e.g. 300 seconds); or no TTL with explicit invalidation
- **Invalidation:** Delete key on lot/zone/slot create/update/delete

### MongoDB

- No schema changes
- New: connection option `readPreference` for read-heavy queries

## API Design

### Internal interfaces

| Component | Interface | Purpose |
|-----------|-----------|---------|
| `mqttOccupancyQueue` | `enqueue(item)` | Push occupancy payload to queue |
| `mqttOccupancyQueue` | `drain(callback)` | Process batch; callback receives array of items |
| `lotCache` | `getLot(lot_id)` → Promise<Lot\|null> | Get from cache or DB |
| `lotCache` | `invalidateLot(lot_id)` | Remove from cache |
| `lotCache` | `setLot(lot_id, lot)` | Store in cache |
| `dbReadPreference` | `getReadOptions(useSecondary)` | `{ readPreference: 'secondary' }` when enabled |

### Config / env

| Key | Default | Purpose |
|-----|---------|---------|
| `OCCUPANCY_BATCH_INTERVAL_MS` | 500 | Worker drain interval |
| `OCCUPANCY_QUEUE_MAX_SIZE` | 10000 | Max queue size; drop or backpressure |
| `REDIS_URL` | (empty) | Redis connection; empty = cache disabled |
| `LOT_CACHE_TTL_SECONDS` | 300 | Cache TTL when using TTL-based expiry |
| `MONGODB_READ_PREFERENCE` | primary | `secondary` for read-heavy when replica set |

## Component Breakdown

| Component | File | Responsibility |
|-----------|------|----------------|
| Occupancy queue | `backend/services/mqttOccupancyQueue.js` | Enqueue, drain, batch processing |
| Batch worker | Same or `mqttOccupancyQueue` | setInterval drain, call occupancyService batch |
| occupancyService | `backend/services/occupancyService.js` | Add `reportOccupancyBatch(updates[])` |
| Lot cache | `backend/lib/lotCache.js` | getLot, invalidateLot, Redis or in-memory fallback |
| lotHelpers | `backend/lib/lotHelpers.js` | resolveLotZoneSlot uses lotCache.getLot when available |
| Mongoose/Connection | `backend/mongodb.js` or new helper | readPreference for queries |
| Controllers | GuidanceController, KioskController | Use secondary for available-slots, slot lists |
| Mutation routes | ZoneController, LotController, etc. | Call lotCache.invalidateLot after lot/zone/slot changes |

## Design Decisions

### 1. In-memory queue (Phase 2a) vs. Redis/Bull (Phase 2b)

**Decision:** Start with in-memory queue; document Redis/Bull as future option.

**Rationale:** Simpler; no new infra for first rollout. Lost-on-restart acceptable for occupancy (sensors will re-report). Redis can be added later for multi-instance.

### 2. Lot cache: Redis required for production

**Decision:** Redis optional; in-memory cache fallback when Redis unavailable.

**Rationale:** Single-instance can use in-memory; multi-instance or shared cache needs Redis. Graceful degradation.

### 3. Batch: Merge updates for same slot

**Decision:** When batching, if multiple updates for same (lot_id, zone_id, slot_id), keep only the latest (by status or enqueued_at).

**Rationale:** Avoids redundant updates; final state is what matters.

### 4. Read replica: Opt-in per query

**Decision:** Use `readPreference: 'secondary'` only for specific read-heavy queries when env indicates replica set.

**Rationale:** Session entry, payment, occupancy writes must use primary. Guidance and kiosk available-slots are read-only and can tolerate slight replication lag.

## Non-Functional Requirements

| Requirement | Target |
|-------------|--------|
| **Latency** | Occupancy updates visible within batch interval (e.g. 500 ms) + processing time |
| **Throughput** | Batch reduces DB writes by ~5–10x for occupancy |
| **Cache hit rate** | Target >70% for lot cache on read-heavy paths when Redis up |
| **Degradation** | No crash when Redis down; fallback to DB |
| **Replica lag** | Read replica may lag by seconds; acceptable for available-slots |
