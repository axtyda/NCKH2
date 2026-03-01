/**
 * One-off migration: add TTL index on SlotOccupancyHistory.detected_at.
 * Existing documents older than TTL will be removed by MongoDB's TTL monitor.
 *
 * Usage: from backend folder, MONGODB_URI and optional SLOT_OCCUPANCY_HISTORY_TTL_DAYS set:
 *   node scripts/addOccupancyTTLIndex.js
 *
 * Notes:
 * - On large collections, index creation may take time. Prefer running during low traffic.
 * - MongoDB builds the index in the background; the script exits once the index is created.
 * - To change TTL after the index exists: MongoDB does not allow changing expireAfterSeconds
 *   via createIndex again (IndexOptionsConflict). Either drop the index and re-run this script,
 *   or use collMod: db.runCommand({ collMod: "slotoccupancyhistories", index: { keyPattern: { detected_at: 1 }, expireAfterSeconds: <seconds> } })
 */
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const mongoose = require("mongoose");
const SlotOccupancyHistory = require("../models/SlotOccupancyHistory");

async function main() {
  const uri = process.env.MONGODB_URI || process.env.MONGODB_URI_TEST;
  if (!uri) {
    console.error("Set MONGODB_URI or MONGODB_URI_TEST");
    process.exit(1);
  }
  await mongoose.connect(uri);
  const rawTtlDays = parseInt(process.env.SLOT_OCCUPANCY_HISTORY_TTL_DAYS || "90", 10);
  const ttlDays = Number.isNaN(rawTtlDays) || rawTtlDays < 1 ? 90 : rawTtlDays;
  const expireAfterSeconds = ttlDays * 24 * 60 * 60;
  try {
    await SlotOccupancyHistory.collection.createIndex(
      { detected_at: 1 },
      { expireAfterSeconds }
    );
    console.log(`TTL index created on SlotOccupancyHistory.detected_at (expire after ${ttlDays} days).`);
  } catch (e) {
    if (e.code === 85 || (e.message && e.message.includes("IndexOptionsConflict"))) {
      console.error("TTL index already exists with different options. To change TTL:");
      console.error("  1. Drop the index, then re-run this script; or");
      console.error("  2. Use MongoDB collMod to update expireAfterSeconds on the existing index.");
    }
    throw e;
  }
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
