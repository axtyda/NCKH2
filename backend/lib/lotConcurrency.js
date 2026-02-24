const mongoose = require("mongoose");
const Lot = require("../models/Lot");

/**
 * Build arrayFilters for zone + slot used in atomic Lot.updateOne (match by zone_id/slot_id or alternates).
 */
function slotArrayFilters(zone_id, slot_id) {
  const zoneOr = [{ "z.zone_id": zone_id }];
  if (mongoose.Types.ObjectId.isValid(zone_id) && String(zone_id).length === 24)
    zoneOr.push({ "z.zoneID": new mongoose.Types.ObjectId(zone_id) });
  const slotOr = [{ "s.slot_id": slot_id }, { "s.slotNumber": slot_id }];
  if (mongoose.Types.ObjectId.isValid(slot_id) && String(slot_id).length === 24)
    slotOr.push({ "s.slotID": new mongoose.Types.ObjectId(slot_id) });
  return [{ $or: zoneOr }, { $or: slotOr }];
}

/**
 * Thrown when a Lot save fails due to concurrent modification (VersionError)
 * after one retry. Controllers should respond with 409 Conflict.
 */
class ConcurrentModificationError extends Error {
  constructor(message = "Lot was modified by another request; please retry.") {
    super(message);
    this.name = "ConcurrentModificationError";
    this.statusCode = 409;
  }
}

/**
 * Save a Lot document with one retry on Mongoose VersionError.
 * If the first save() fails with VersionError, re-fetches the lot, calls reapplyFn(freshLot),
 * then save() again. If the retry also hits VersionError, throws ConcurrentModificationError.
 *
 * @param {import('mongoose').Document} lot - The lot document (already mutated)
 * @param { (freshLot: import('mongoose').Document) => Promise<void> } reapplyFn - Mutate freshLot in place (same logical change as the first mutation)
 * @throws {ConcurrentModificationError} when retry save fails with VersionError
 */
async function saveLotWithRetry(lot, reapplyFn) {
  try {
    await lot.save();
    return;
  } catch (e) {
    if (e.name !== "VersionError") throw e;
  }

  const fresh = await Lot.findOne({ lot_id: lot.lot_id });
  if (!fresh) throw new ConcurrentModificationError();

  await reapplyFn(fresh);

  try {
    await fresh.save();
  } catch (e2) {
    if (e2.name === "VersionError") throw new ConcurrentModificationError();
    throw e2;
  }
}

module.exports = {
  saveLotWithRetry,
  ConcurrentModificationError,
  slotArrayFilters,
};
