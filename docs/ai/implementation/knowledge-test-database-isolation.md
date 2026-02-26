---
title: Test Database Isolation for MongoDB
description: Using a separate MongoDB database for Jest tests to avoid clobbering demo/production data.
---

## Overview

This knowledge entry documents how the backend isolates **test database state** from development/production data when running Jest. The key goal is to prevent integration tests from wiping or mutating real data (e.g., demo users and guest cards) by routing all test connections to a separate MongoDB database.

## Implementation Details

- **Entry point**: `backend/mongodb.js`
- **Core behavior**:
  - Determines the MongoDB URI via a small helper, `getMongoUri()`.
  - Uses `MONGODB_URI` for normal (development/production) runs.
  - When `NODE_ENV === "test"`:
    - If `MONGODB_URI_TEST` is set, it connects to that URI.
    - Otherwise, it derives a test DB URI by appending `_test` to the database segment of `MONGODB_URI` (e.g., `mongodb://localhost:27017/NCKH` → `mongodb://localhost:27017/NCKH_test`).
  - `connectDB()` then uses this URI to call `mongoose.connect`.

```1:29:backend/mongodb.js
const mongoose = require("mongoose");

function getMongoUri() {
  const baseUri = process.env.MONGODB_URI || "mongodb://localhost:27017/NCKH";

  if (process.env.NODE_ENV === "test") {
    if (process.env.MONGODB_URI_TEST) {
      return process.env.MONGODB_URI_TEST;
    }

    // Derive a test DB name by appending "_test" to the database segment
    return baseUri.replace(/([^/]+)$/, "$1_test");
  }

  return baseUri;
}

const connectDB = async () => {
  try {
    const mongoUri = getMongoUri();
    await mongoose.connect(mongoUri);
    console.log("Connected to DB");
  } catch (err) {
    console.error("Failed to connect to MongoDB:", err);
    process.exit(1);
  }
};

module.exports = connectDB;
```

- **Env configuration** (`backend/.env.example`):
  - `MONGODB_URI` remains the primary URI for non-test environments.
  - `MONGODB_URI_TEST` is optional; if defined, Jest will use it instead of deriving a `_test` DB name.

```11:18:backend/.env.example
# MongoDB connection URI (development/production)
MONGODB_URI=mongodb://localhost:27017/NCKH

# Optional separate MongoDB URI for tests (Jest).
# If not set, tests will use MONGODB_URI with "_test" appended to the DB name.
# Example: mongodb://localhost:27017/NCKH_test
MONGODB_URI_TEST=
```

## Dependencies

- **Internal**:
  - `mongoose` (for `mongoose.connect`).
  - All modules that call `connectDB()` (e.g., Jest integration tests, `server.js`, seed scripts) indirectly depend on this URI selection logic.
- **Environment variables**:
  - `MONGODB_URI` — base URI for dev/prod.
  - `MONGODB_URI_TEST` — optional explicit URI for test database.
  - `NODE_ENV` — controls whether test isolation behavior is active.

## Visual Diagrams

```mermaid
flowchart TD
  A[Start tests (Jest)] --> B[process.env.NODE_ENV === "test"]
  B --> C[getMongoUri()]
  C --> D{MONGODB_URI_TEST set?}
  D -- Yes --> E[Use MONGODB_URI_TEST]
  D -- No --> F[Derive URI by appending "_test"]
  E --> G[mongoose.connect(testUri)]
  F --> G
  G --> H[Tests run against isolated DB]
```

## Additional Insights

- **Problem solved**: Previously, integration tests such as `SessionLookupByRfid.integration.test.js` deleted and recreated `User`, `GuestCard`, `Session`, and `Lot` documents directly in the main database, which caused seeded demo data (e.g., guest RFIDs, `DEFAULT_GUEST_USER_ID`) to be overwritten by test fixtures like `G-MULTI` / `CARD-MULTI`.
- **Test safety**: With isolation enabled, tests can freely `deleteMany({})` and create synthetic users/cards without affecting developer demo environments or production-like databases.
- **Migration note**: Existing scripts like `scripts/seedDemoData.js` continue to operate on `MONGODB_URI` (dev/prod DB). Jest simply points to a different DB via `NODE_ENV=test`.

## Metadata

- **Analysis date**: 2026-02-26
- **Depth**: Shallow–medium (single module + env pattern)
- **Files touched**:
  - `backend/mongodb.js`
  - `backend/.env.example`

## Next Steps

- Optionally set `MONGODB_URI_TEST` explicitly in your local `.env` to control the exact test database name.
- Consider documenting this pattern in contributor docs so future tests and scripts assume a dedicated test DB and avoid direct operations on the main database.

