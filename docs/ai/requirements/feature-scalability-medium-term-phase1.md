---
phase: requirements
title: Requirements & Problem Understanding - Scalability Medium-Term Phase 1
description: Room-based slot_occupancy emit, SlotOccupancyHistory TTL, DeviceTelemetry sampling to improve IoT and real-time scalability
---

# Requirements & Problem Understanding — Scalability Medium-Term Phase 1

## Problem Statement
**What problem are we solving?**

- **Broadcast overload:** `slot_occupancy` and `mqtt_message` are emitted to **all** Socket.io clients via `io.emit()`. Dashboards showing only one lot still receive events for every slot in every lot. As slot count and client count grow, bandwidth and client CPU waste scale poorly.
- **Unbounded history:** `SlotOccupancyHistory` has no expiry. Each occupancy change inserts a new document. A lot with 200 slots and moderate traffic can generate thousands of documents per day; collections grow indefinitely, hurting queries and storage.
- **DeviceTelemetry write storm:** Every MQTT `parking/devices/{id}/status` message with `metrics` creates a new `DeviceTelemetry` document. With many devices reporting every 5–10 seconds, write volume and storage grow quickly without proportional value.

**Who is affected?**
- **Operators** with dashboards open—slower updates, higher CPU, especially when multiple lots are active.
- **Backend** under load—excessive MongoDB writes and Socket.io broadcasts.
- **OPS/infrastructure**—storage growth, query slowdowns over time.

**Current situation**
- `occupancyService.reportOccupancy` calls `io.emit('slot_occupancy', ...)`.
- `mqttService.handleMessage` calls `io.emit('mqtt_message', ...)` for every MQTT message.
- `SlotOccupancyHistory` has no TTL index.
- Every device status message with `data.metrics` creates a `DeviceTelemetry` document.

## Goals & Objectives
**What do we want to achieve?**

- **Primary goals**
  - Emit `slot_occupancy` only to clients subscribed to the relevant lot (`lot:{lot_id}`).
  - Add TTL to `SlotOccupancyHistory` so old records auto-expire (e.g. 90 days).
  - Sample `DeviceTelemetry`—store only a subset of device status messages (e.g. 1 per minute per device) to cut write volume.
- **Secondary goals**
  - Document client requirement to call `subscribe_lot(lot_id)` for real-time updates.
- **Non-goals (out of scope)**
  - Scoping `mqtt_message` to lot rooms (deferred to future phase; Phase 1 addresses `slot_occupancy` only).
  - MQTT queue + batch processing (Phase 2).
  - Lot/slot layout caching (Phase 2).
  - Read replicas or horizontal scaling.

## User Stories & Use Cases
**How will users interact with the solution?**

- As an **operator**, I want my dashboard to receive only updates for the lot I'm viewing so that the UI stays responsive and network usage is reasonable.
- As an **OPS team member**, I want occupancy history to auto-expire so that the database stays manageable without manual cleanup.
- As a **system administrator**, I want device telemetry writes reduced so that MongoDB and storage scale better with many IoT devices.

**Key workflows**
- Client connects to Socket.io → joins `lot:LOT1` via `subscribe_lot("LOT1")` → receives only `slot_occupancy` for LOT1.
- Occupancy report → `reportOccupancy` → emit to `lot:{lot_id}` → only subscribed clients notified.
- SlotOccupancyHistory documents older than TTL (e.g. 90 days) are automatically removed by MongoDB.
- Device sends status every 5s → backend stores telemetry only every 10th message (or 1 per minute) → write volume reduced ~90%.

**Edge cases**
- Client never calls `subscribe_lot` → receives no `slot_occupancy` (documented as required; backward-incompatible for clients that relied on global broadcast).
- TTL index creation on existing large collection → may take time; run during low-traffic window.
- Device sends status very rarely → still store at least first/heartbeat samples.

## Success Criteria
**How will we know when we're done?**

- `slot_occupancy` is emitted only to `io.to('lot:' + lot_id)` (plus optional global emit for backward compatibility if desired).
- `SlotOccupancyHistory` has a TTL index on `detected_at` with configurable `expireAfterSeconds`.
- `DeviceTelemetry` inserts are sampled (configurable ratio or interval); `Device.mqtt.last_seen_at` still updated on every message.
- First status message per device per interval is stored; subsequent samples follow the configured interval (ensures rare senders still get at least one sample).
- Clients that call `subscribe_lot(lot_id)` receive occupancy updates; clients that don't receive none (or all, if global fallback is kept).
- Client bandwidth reduced for dashboards viewing a single lot (no cross-lot events).
- All tests pass; no regression in existing occupancy or device flows.

## Constraints & Assumptions
**What limitations do we need to work within?**

- **Technical:** Socket.io rooms already exist (`subscribe_lot`, `subscribe_kiosk`); we are changing who receives `slot_occupancy`, not adding new infrastructure.
- **Business / time:** None identified.
- **Backward compatibility:** Clients that do not call `subscribe_lot` will stop receiving `slot_occupancy`. This is acceptable; documentation will state the requirement. Alternatively, emit to both room and global for a transition period.
- **Assumptions:** TTL default 90 days is acceptable; DeviceTelemetry sampling does not need per-message retention for analytics.

## Questions & Open Items
**What do we still need to clarify?**

- **Backward compatibility:** Emit to room only (breaking) vs. room + global (transition)? Does this require stakeholder approval?
- **DeviceTelemetry sampling:** Fixed ratio (e.g. 1 in 10) vs. time-based (e.g. max 1 per minute per device)?
