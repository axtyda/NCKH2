---
phase: implementation
title: Implementation Guide
description: Technical implementation notes, patterns, and code guidelines
---

# Implementation Guide

## Development Setup
**How do we get started?**

- Prerequisites and dependencies
- Environment setup steps
- Configuration needed
- **First admin:** Run `node scripts/seedAdmin.js` from `backend/` to create a test admin (see root README and `knowledge-backend.md`).

## Code Structure
**How is the code organized?**

- **[knowledge-top-level-features.md](knowledge-top-level-features.md)** – Broad map of all top-level API areas (route groups), documented feature modules, and pointers to deep-dive knowledge docs. Use for onboarding or choosing an entry point for capture-knowledge.
- Directory structure
- Module organization
- Naming conventions

## Implementation Notes
**Key technical details to remember:**

### Feature and knowledge docs (session, users, RFID, billing)
- **[knowledge-session.md](knowledge-session.md)** – Session module: entry (unified `/entry`, guest-entry; **`gate_id`** required; gate opens via MQTT after create; 503 if gate has controller but MQTT unavailable), exit, calculate-bill precedence (`BILL_PREFER_FIXED_WHEN_BOTH`), session completion mode.
- **[knowledge-session-controller.md](knowledge-session-controller.md)** – SessionController: handlers table (including `unifiedEntry` and `guestEntry`), route order, core logic.
- **[feature-users-membership-rfid.md](feature-users-membership-rfid.md)** – Users API allowlist (no `membership_plan`/`rfid_cards` on create/update), admin-only `grant-membership` and `assign-rfid`, RFID uniqueness (`lib/rfidUniqueness.js`), auto-assign RFID when granting membership if user had none.
- **[knowledge-iot-devices-mqtt.md](knowledge-iot-devices-mqtt.md)** – IoT devices: MQTT topics, Device model (role: sensor/light/ventilation/gate_controller/generic), DeviceController, pairing, control, and reader workflows.
- **Postman:** `backend/postman/README.md` – Collections, run order, session entry, users/membership/RFID endpoints, calculate-bill config.

### Patterns & Best Practices
- Design patterns being used
- Code style guidelines
- Common utilities/helpers

## Integration Points
**How do pieces connect?**

- API integration details
- Database connections
- Third-party service setup

## Error Handling
**How do we handle failures?**

- Error handling strategy
- Logging approach
- Retry/fallback mechanisms

## Performance Considerations
**How do we keep it fast?**

- Optimization strategies
- Caching approach
- Query optimization
- Resource management

## Security Notes
**What security measures are in place?**

- Authentication/authorization
- Input validation
- Data encryption
- Secrets management

