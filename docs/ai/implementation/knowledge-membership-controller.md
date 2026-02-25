# Knowledge: Membership & Non-Membership Controllers

## Overview

**Entry points:**  
- `backend/controllers/MembershipController.js`  
- `backend/routes/membershipRoutes.js`  
- `backend/routes/nonMembershipRoutes.js`  
- `backend/controllers/NonMembershipController.js`  

**Purpose:** Provide CRUD APIs for **membership packages** (`Membership`) and **non-membership transactions** (`NonMembership`). These handlers sit behind authenticated routes under `/api/memberships` and `/api/non-memberships`, exposing simple RESTful endpoints to create, list, retrieve, update, and delete membership-related records.  
**Language:** Node.js (Express, CommonJS, Mongoose)  
**High-level behavior:**  
- Membership: Manage subscription-style packages with a `name` and `stat` (duration in months, price). `membership_id` is auto-generated with `MEM` prefix if not provided.  
- Non-membership: Manage standalone payment transactions with `amount` and `currency` (`USD` or `VND`), with auto-generated `non_membership_id` (`NMB` prefix).  
- Both controllers perform basic input validation, call corresponding Mongoose models, and return JSON `{ success, data?/message }` with appropriate HTTP status codes.

---

## Implementation Details

### MembershipController (`backend/controllers/MembershipController.js`)

#### Exports (handlers)

| Handler                 | Method | Route (via membershipRoutes) | Description |
|-------------------------|--------|------------------------------|-------------|
| `getAllMemberships`     | GET    | `/api/memberships/`         | Return all membership packages. |
| `getMembershipById`     | GET    | `/api/memberships/:id`      | Fetch a single membership by `membership_id`. |
| `createMembership`      | POST   | `/api/memberships/`         | Create a new membership; requires `name` and `stat.{duration, price}`. |
| `updateMembership`      | PUT    | `/api/memberships/:id`      | Update membership identified by `membership_id`. |
| `deleteMembership`      | DELETE | `/api/memberships/:id`      | Hard-delete membership identified by `membership_id`. |

#### Core logic and execution flow

- **getAllMemberships**
  - `Membership.find()` to fetch all documents.
  - Response: `200` with `{ success: true, data: memberships }`.
  - Errors: `500` with `{ success: false, message: "Lỗi server", error: error.message }`.

- **getMembershipById**
  - Reads `req.params.id` and calls `Membership.findOne({ membership_id: req.params.id })`.
  - If not found: `404` with `{ success: false, message: "Không tìm thấy gói thành viên" }`.
  - If found: `200` with `{ success: true, data: membership }`.
  - Errors: `500` on unexpected exceptions.

- **createMembership**
  - Destructures `{ name, stat }` from `req.body`.
  - Validates that `name`, `stat`, `stat.duration`, and `stat.price` are present; otherwise `400` (`"Thiếu thông tin bắt buộc"`).
  - Creates `new Membership({ name, stat })` and `save()`s it.
  - `membership_id` is filled by the model's `pre("save")` hook if missing (format: `MEM` + last 8 chars of `_id`).
  - Success: `201` with `{ success: true, data: membership }`.
  - Duplicate key (`error.code === 11000`): `400` with `"Gói thành viên đã tồn tại"`.
  - Other errors: `500` with generic server error message.

- **updateMembership**
  - Reads `{ name, stat }` from `req.body` (no additional validation in controller).
  - Uses `Membership.findOneAndUpdate({ membership_id: req.params.id }, { name, stat }, { new: true, runValidators: true })`.
  - Not found: `404` with `"Không tìm thấy gói thành viên"`.
  - Success: `200` with `{ success: true, data: membership }`.
  - Errors: `500` on any thrown exception (validation or DB errors).

- **deleteMembership**
  - Calls `Membership.findOneAndDelete({ membership_id: req.params.id })`.
  - Not found: `404` with `"Không tìm thấy gói thành viên"`.
  - Success: `200` with `{ success: true, message: "Xóa gói thành viên thành công" }`.
  - Errors: `500` on unexpected exceptions.

#### Key patterns (Membership)

- **Stable external identifier:** All read/update/delete operations use `membership_id` as public ID, not MongoDB `_id`.
- **Model-driven ID generation:** `MembershipSchema.pre("save")` ensures a unique `membership_id` with `MEM` prefix when not provided explicitly.
- **Minimal validation at controller level:** Only `createMembership` enforces presence of `name` and `stat.duration/price`; other constraints rely on Mongoose schema.
- **Simple, consistent response envelope:** All endpoints return `{ success, data?/message, error? }` with Vietnamese messages.

---

### MembershipRoutes (`backend/routes/membershipRoutes.js`)

#### Route table

| Method | Path                    | Handler                                | Description |
|--------|-------------------------|----------------------------------------|-------------|
| GET    | `/api/memberships/`    | `MembershipController.getAllMemberships` | List all memberships. |
| GET    | `/api/memberships/:id` | `MembershipController.getMembershipById` | Get membership by `membership_id`. |
| POST   | `/api/memberships/`    | `MembershipController.createMembership`  | Create membership package. |
| PUT    | `/api/memberships/:id` | `MembershipController.updateMembership`  | Update membership package. |
| DELETE | `/api/memberships/:id` | `MembershipController.deleteMembership`  | Delete membership package. |

Mounted in `backend/server.js` as:

- `app.use("/api/memberships", authenticate, membershipRoutes);`

So all membership routes require authentication via `authenticate` middleware.

---

### NonMembershipController (`backend/controllers/NonMembershipController.js`)

Although the user entry point was `nonMembershipRoutes.js`, understanding its behavior requires the paired controller and model.

#### Exports (handlers)

| Handler                    | Method | Route (via nonMembershipRoutes)           | Description |
|----------------------------|--------|-------------------------------------------|-------------|
| `getAllNonMemberships`     | GET    | `/api/non-memberships/`                  | List all non-membership transactions. |
| `getNonMembershipById`     | GET    | `/api/non-memberships/:non_membership_id` | Get transaction by `non_membership_id`. |
| `createNonMembership`      | POST   | `/api/non-memberships/`                  | Create a new non-membership transaction. |
| `updateNonMembership`      | PUT    | `/api/non-memberships/:non_membership_id` | Update transaction by `non_membership_id`. |
| `deleteNonMembership`      | DELETE | `/api/non-memberships/:non_membership_id` | Delete transaction by `non_membership_id`. |

#### Core logic and execution flow

- **getAllNonMemberships**
  - `NonMembership.find()` to fetch all records.
  - `200` with `{ success: true, data: nonMemberships }` on success.
  - `500` with generic server error payload on failure.

- **getNonMembershipById**
  - Reads `req.params.non_membership_id`.
  - `NonMembership.findOne({ non_membership_id })`.
  - Not found: `404` with `"Không tìm thấy giao dịch"`.
  - Success: `200` with `{ success: true, data: nonMembership }`.
  - Errors: `500` on exceptions.

- **createNonMembership**
  - Reads `{ amount, currency }` from `req.body`.
  - Validates both fields exist; if missing, `400` with `"Thiếu thông tin bắt buộc"`.
  - Constructs `new NonMembership({ amount, currency })` and saves it.
  - `non_membership_id` is auto-generated by the model's `pre("save")` (prefix `NMB`).
  - Success: `201` with `{ success: true, data: nonMembership }`.
  - Errors: `500` on exceptions (e.g. validation or DB).

- **updateNonMembership**
  - Reads `{ amount, currency }` from `req.body`.
  - `GuestPayment.findOneAndUpdate({ non_membership_id: req.params.non_membership_id }, { amount, currency }, { new: true, runValidators: true })`.
  - Not found: `404` with `"Không tìm thấy giao dịch"`.
  - Success: `200` with `{ success: true, data: nonMembership }`.
  - Errors: `500` on exceptions.

- **deleteNonMembership**
  - `GuestPayment.findOneAndDelete({ non_membership_id: req.params.non_membership_id })`.
  - Not found: `404` with `"Không tìm thấy giao dịch"`.
  - Success: `200` with `{ success: true, message: "Xóa giao dịch thành công" }`.
  - Errors: `500` on exceptions.

#### Key patterns (GuestPayment)

- **Stable identifier:** All lookups by `non_membership_id`, not `_id`.
- **Enum validation:** `currency` is limited to `["USD", "VND"]` by schema.
- **Model-level ID generation:** `non_membership_id` auto-generated with `NMB` prefix in `pre("save")`.
- **Parallel structure:** Controller and routing mirror the membership CRUD pattern for consistency.

---

### NonMembershipRoutes (`backend/routes/nonMembershipRoutes.js`)

#### Route table

| Method | Path                                    | Handler                                        | Description |
|--------|-----------------------------------------|------------------------------------------------|-------------|
| GET    | `/api/non-memberships/`                | `NonMembershipController.getAllNonMemberships` | List all non-membership transactions. |
| GET    | `/api/non-memberships/:non_membership_id` | `NonMembershipController.getNonMembershipById` | Get transaction by `non_membership_id`. |
| POST   | `/api/non-memberships/`                | `NonMembershipController.createNonMembership`  | Create a new transaction. |
| PUT    | `/api/non-memberships/:non_membership_id` | `NonMembershipController.updateNonMembership`  | Update transaction. |
| DELETE | `/api/non-memberships/:non_membership_id` | `NonMembershipController.deleteNonMembership`  | Delete transaction. |

Mounted in `backend/server.js` as:

- `app.use("/api/non-memberships", authenticate, nonMembershipRoutes);`

All non-membership routes also require authentication.

---

## Dependencies

### Incoming dependencies (what these controllers use)

| Component                      | Type      | Usage |
|--------------------------------|-----------|-------|
| `../models/Membership`        | Internal  | Mongoose model used by `MembershipController` for CRUD on membership packages. |
| `../models/GuestPayment`      | Internal  | Mongoose model used by `NonMembershipController` (guest payments) for CRUD on guest payment transactions and rate cards. |
| `mongoose`                    | External  | Underlying ODM used by both models for schema, validation, and auto-generated `_id`. |
| `express.Router()`            | External  | Used in `membershipRoutes` and `nonMembershipRoutes` to define route handlers. |

Depth 2 (through models):

| Component                 | Type      | Usage |
|---------------------------|-----------|-------|
| `MembershipSchema`        | Internal  | Defines `membership_id`, `name`, `stat.duration`, `stat.price` (Decimal128), and `created_at`/`updated_at` timestamps. Pre-save hook generates `membership_id`. |
| `GuestPaymentSchema`      | Internal  | Defines `non_membership_id`, `amount` (Decimal128), `currency`, `is_rate_card`, and `created_at`/`updated_at` timestamps. Pre-save hook generates `non_membership_id`. |

### Outgoing dependencies (who uses these controllers/routes)

| Consumer            | Usage |
|---------------------|-------|
| `backend/routes/membershipRoutes.js` | Wires HTTP verbs and paths to `MembershipController` handlers. |
| `backend/routes/nonMembershipRoutes.js` | Wires HTTP verbs and paths to `NonMembershipController` handlers. |
| `backend/server.js` | Mounts routers under `/api/memberships` and `/api/non-memberships` with `authenticate` middleware, making these controllers the main API entry points for membership and non-membership flows. |

Depth 3:

- Any client (frontend, kiosk admin UI, external integrators) that calls `/api/memberships` or `/api/non-memberships` will indirectly depend on these controllers and models.

---

## Visual Diagrams

### High-level request flow

```mermaid
flowchart LR
  Client -->|HTTP| Server
  Server -->|authenticate| MembershipRoutes
  Server -->|authenticate| NonMembershipRoutes
  MembershipRoutes --> MembershipController
  NonMembershipRoutes --> NonMembershipController
  MembershipController --> MembershipModel[models/Membership]
  NonMembershipController --> GuestPaymentModel[models/GuestPayment]
  MembershipModel --> MongoDB
  GuestPaymentModel --> MongoDB
```

### Sequence: Create membership (POST /api/memberships)

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server (/api)
  participant R as membershipRoutes
  participant MC as MembershipController
  participant M as Membership model

  C->>S: POST /api/memberships { name, stat }
  S->>R: Route request
  R->>MC: createMembership(req, res)
  MC->>MC: Validate required fields
  MC->>M: new Membership({ name, stat })
  MC->>M: save() (pre-save generates membership_id if missing)
  M-->>MC: persisted membership
  MC-->>C: 201 { success: true, data }
```

### Sequence: Create non-membership transaction (POST /api/non-memberships)

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server (/api)
  participant R as nonMembershipRoutes
  participant NMC as NonMembershipController
  participant GP as GuestPayment model

  C->>S: POST /api/non-memberships { amount, currency }
  S->>R: Route request
  R->>NMC: createNonMembership(req, res)
  NMC->>NMC: Validate amount & currency
  NMC->>GP: new GuestPayment({ amount, currency })
  NMC->>GP: save() (pre-save generates non_membership_id if missing)
  GP-->>NMC: persisted transaction
  NMC-->>C: 201 { success: true, data }
```

---

## Additional Insights

- **Hard deletes vs soft deletes:** Both `deleteMembership` and `deleteNonMembership` use `findOneAndDelete`, removing documents from the database entirely (unlike the Lot soft-archive pattern). If historical reporting or audit trails are required, consider switching to a soft-delete pattern (`status` + timestamp) instead.
- **Validation coverage:** Controllers perform only minimal presence checks on required fields. Type, range, and enum validation rely on Mongoose schemas. If these APIs are exposed to less-trusted clients, adding richer validation (and clearer error translation) at the controller or service layer may improve robustness.
- **Currency handling:** `GuestPayment` restricts `currency` to `USD` and `VND`. If the system may later expand supported currencies, enums and business rules will need corresponding updates.
- **Timestamps:** Both `Membership` and `GuestPayment` now use `created_at` and `updated_at` for auditing. Downstream reporting or analytics code should rely on these normalized fields.

---

## Design Assessment: Guest vs User (Two Controllers, Two Schemas)

**Use case (summary):** Parking supports **guests** (unregistered, temporary RFID at entry, charged by time and/or per session) and **users** (registered, personal RFID, monthly plan → session cost zero). Question: Is having two controllers and two schemas good practice, and is the design up to standard?

### Verdict: Two schemas and two controllers are appropriate

| Criterion | Assessment |
|-----------|------------|
| **Domain alignment** | **Membership** = subscription *product* (plan catalog: name, duration, price). **GuestPayment** (legacy NonMembership) = guest *payment/rate* data (amount, currency). Different entities, lifecycles, and access patterns → separate collections and APIs are correct. |
| **REST / backend-patterns** | Resource-based URLs (`/api/memberships`, `/api/non-memberships`), one controller per resource, CRUD per resource. Matches standard REST and backend-patterns skill. |
| **Normalization (database-schema-designer)** | No transitive dependency between “plan” and “transaction”; different attributes and cardinality (few plans vs many payments/rates). Two collections support 3NF-style separation. |

### How the use case maps today

- **User (registered):** `User.membership_plan.plan` references `Membership`. Session logic uses `membership_covered_at_entry` and current plan dates → bill = 0 when membership is active.
- **Guest:** SessionController uses **NonMembership** as the *latest rate card*: `NonMembership.findOne({ currency: 'VND' }).sort({ createAt: -1 })` and uses `amount` as the rate (e.g. per hour). So NonMembership currently serves both “rate configuration” and “transaction” semantics in one collection.

### Gaps and improvements (up-to-standard checklist)

| Area | Current | Recommendation (backend-patterns / database-schema-designer) |
|------|---------|----------------------------------------------------------------|
| **Money types** | `Number` for `stat.price` (Membership) and `amount` (NonMembership) | Use **Decimal128** (Mongoose) or store in smallest unit (e.g. cents) to avoid float rounding. Database-schema-designer: “DECIMAL for money”, “NEVER FLOAT for money”. |
| **Timestamp consistency** | `created_at` vs `createAt`; no `updated_at` on either | Use **created_at** and **updated_at** on both; enable `updatedAt` in schema options for updates. |
| **Rate vs payment semantics** | NonMembership used as “latest rate” and as generic CRUD “transaction” | Prefer splitting: e.g. **GuestRate** (currency, rate_per_hour, effective_from) for billing config, and **GuestPayment** or **SessionCharge** (session_id, amount, currency, paid_at) for actual charges — or document clearly that “latest by createAt” = rate and others = payments. |
| **Session → payment link** | Session has `bill` (amount, status, receipt) but no FK to a NonMembership document | Optional: add `guest_payment_id` (ref NonMembership or future GuestPayment) on Session for audit and reporting. |
| **Naming** | “NonMembership” is negative and vague | Consider **GuestRate** / **GuestPayment** or **OneTimeCharge** for clarity. |
| **Indexing** | Unique on `membership_id` / `non_membership_id` | Add index on `(currency, createAt)` (or `created_at`) for the “latest rate by currency” query if keeping single collection. |

### Summary

- **Two controllers + two schemas:** Good practice for this domain; keep them.
- **Standards:** Align money handling (Decimal128/smallest unit), timestamps, and naming; clarify or split “rate” vs “payment” for NonMembership; optionally link Session to guest payment for traceability.

---

## Metadata

| Field | Value |
|-------|-------|
| **Date** | 2026-02-25 |
| **Depth** | 3 (routes → controllers → models → mongoose) |
| **Files touched** | `backend/controllers/MembershipController.js`, `backend/models/Membership.js`, `backend/routes/membershipRoutes.js`, `backend/controllers/NonMembershipController.js`, `backend/models/NonMembership.js`, `backend/routes/nonMembershipRoutes.js`, `backend/server.js` (referenced) |

---

## Next Steps

- Align delete semantics (hard vs soft delete) with the rest of the domain (e.g. lots) if historical data retention is important.
- Add explicit validation and more structured error responses (e.g. error codes) to make the APIs easier to consume by clients.
- If memberships and non-memberships participate in the same payment/settlement flows, consider documenting the upstream payment orchestration and how these records are created/consumed there.

