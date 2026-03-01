---
phase: implementation
title: Implementation Guide - Scalability Medium-Term Phase 2
description: MQTT queue, Lot caching, read replica
---

# Implementation Guide — Scalability Medium-Term Phase 2

## Prerequisites
- **Phase 1** (room-based emit, TTL, DeviceTelemetry sampling) should be complete
- Redis (optional): `npm install ioredis`
- MongoDB replica set (optional, for read replica)

## Code Changes Overview

### 1. MQTT occupancy queue + batch worker

**New file:** `backend/services/mqttOccupancyQueue.js`

```javascript
const occupancyService = require('./occupancyService');

const queue = [];
const BATCH_INTERVAL_MS = parseInt(process.env.OCCUPANCY_BATCH_INTERVAL_MS || '500', 10);
const MAX_QUEUE_SIZE = parseInt(process.env.OCCUPANCY_QUEUE_MAX_SIZE || '10000', 10);
let io = null;

function setIo(socketIo) { io = socketIo; }

function enqueue(item) {
  if (queue.length >= MAX_QUEUE_SIZE) return false; // or drop oldest
  queue.push({ ...item, enqueued_at: Date.now() });
  return true;
}

function drain() {
  if (queue.length === 0) return;
  const batch = queue.splice(0, 500); // or configurable
  // Dedupe by (lot_id, zone_id, slot_id) - keep latest
  const latest = new Map();
  for (const item of batch) {
    const key = `${item.lot_id}:${item.zone_id}:${item.slot_id}`;
    latest.set(key, item);
  }
  const updates = Array.from(latest.values());
  occupancyService.reportOccupancyBatch(updates, io).catch(err => console.error('Batch error:', err));
}

function startWorker() {
  setInterval(drain, BATCH_INTERVAL_MS);
}

module.exports = { enqueue, startWorker, setIo };
```

**occupancyService.js:** Add `reportOccupancyBatch(updates, io)`:
- For each update: resolveLotZoneSlot (can use cache), create SlotOccupancyHistory, Lot.updateOne
- Or: bulk SlotOccupancyHistory.insertMany; then grouped Lot.updateOne per lot (complex with arrayFilters)
- Emit slot_occupancy for each unique slot in batch

**mqttService.js:** In slot occupancy handler:
- Replace `occupancyService.reportOccupancy(...)` with `mqttOccupancyQueue.enqueue({ lot_id, zone_id, slot_id, status, ... })`
- On bootstrap: call `mqttOccupancyQueue.startWorker()`, `mqttOccupancyQueue.setIo(io)`

---

### 2. Lot cache

**New file:** `backend/lib/lotCache.js`

```javascript
const Lot = require('../models/Lot');
let redis = null;
const memoryCache = new Map();
const TTL_SEC = parseInt(process.env.LOT_CACHE_TTL_SECONDS || '300', 10);

async function init() {
  const url = process.env.REDIS_URL;
  if (url) {
    const Redis = require('ioredis');
    redis = new Redis(url);
  }
}

async function getLot(lotId) {
  if (redis) {
    const raw = await redis.get(`lot:${lotId}`);
    if (raw) return JSON.parse(raw);
  } else if (memoryCache.has(lotId)) {
    const entry = memoryCache.get(lotId);
    if (entry.expires > Date.now()) return entry.lot;
    memoryCache.delete(lotId);
  }
  const lot = await Lot.findOne({ lot_id: lotId }).lean();
  if (lot && redis) await redis.setex(`lot:${lotId}`, TTL_SEC, JSON.stringify(lot));
  if (lot && !redis) memoryCache.set(lotId, { lot, expires: Date.now() + TTL_SEC * 1000 });
  return lot;
}

async function invalidateLot(lotId) {
  if (redis) await redis.del(`lot:${lotId}`);
  memoryCache.delete(lotId);
}

module.exports = { init, getLot, invalidateLot };
```

**lotHelpers.js:** Update `resolveLotZoneSlot`:
```javascript
const lotCache = require('./lotCache');

async function resolveLotZoneSlot(lotId, zoneId, slotId) {
  const lot = await lotCache.getLot(lotId);
  if (!lot) return { lot: null, zone: null, slot: null };
  const zone = getZoneFromLot(lot, zoneId);
  if (!zone) return { lot, zone: null, slot: null };
  const slot = getSlotFromZone(zone, slotId);
  return { lot, zone, slot };
}
```

**Bootstrap:** Call `lotCache.init()` after connectDB (or lazily on first use).

---

### 3. Cache invalidation points

| File | Mutation | Invalidation |
|------|----------|--------------|
| LotController | create, update, delete lot | invalidateLot(lot_id) |
| ZoneController | create zone, update zone, create slot, update slot, delete slot, layout | invalidateLot(lot_id) |
| occupancyService | reportOccupancy / reportOccupancyBatch | invalidateLot(lot_id) after Lot.updateOne |

---

### 4. Read replica

**New file:** `backend/lib/dbReadPreference.js`

```javascript
const useSecondary = process.env.MONGODB_READ_PREFERENCE === 'secondary';

function getReadOptions() {
  return useSecondary ? { readPreference: 'secondaryPreferred' } : {};
}
```

**GuidanceController.js, KioskController.js:** For Lot.findOne:
```javascript
const { getReadOptions } = require('../lib/dbReadPreference');
const lot = await Lot.findOne({ lot_id }, getReadOptions()).lean();
```

**ZoneController.js:** Same for read-only operations (getZoneById, getSlots, etc.).

---

## Env vars (.env.example)

```
# Scalability Phase 2
OCCUPANCY_BATCH_INTERVAL_MS=500
OCCUPANCY_QUEUE_MAX_SIZE=10000
REDIS_URL=
LOT_CACHE_TTL_SECONDS=300
MONGODB_READ_PREFERENCE=primary
```

---

## Error Handling

- **Queue overflow:** Drop or reject; log
- **Redis down:** lotCache falls back to in-memory or direct DB (implement in getLot)
- **Batch worker error:** Log, continue; queue keeps running

---

## Integration Notes

- Ensure Phase 1 room-based emit is used; batch worker emits slot_occupancy to correct rooms
- lotCache.init can be async; call in bootstrap before routes
- Read preference: Mongoose passes options to queries; verify replica set connection string
