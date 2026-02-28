/**
 * Enforce RFID uniqueness: each RFID may belong to at most one user (rfid_cards)
 * or one GuestCard (card_id). Used when creating/updating users or guest cards.
 * See docs/ai/implementation/feature-users-membership-rfid.md.
 */
const User = require('../models/User');
const GuestCard = require('../models/GuestCard');

/**
 * Check that each RFID in the list is unique across all users and guest cards.
 * Performs set-based lookups instead of per-RFID loops for better scalability.
 *
 * @param {string[]} rfidCards - Array of RFID strings (e.g. user's rfid_cards)
 * @param {{ excludeUserId?: string }} [options] - When updating, exclude this user_id from the "other user" check
 * @returns {Promise<{ ok: true } | { ok: false, message: string }>}
 */
async function checkRfidCardsUniqueness(rfidCards, options = {}) {
  const excludeUserId = options.excludeUserId || null;
  const list = Array.isArray(rfidCards) ? rfidCards : [];
  const normalized = [...new Set(list.map((r) => String(r).trim()).filter(Boolean))];
  if (normalized.length === 0) return { ok: true };

  // Check users in a single query using $in
  const userQuery = {
    rfid_cards: { $in: normalized },
  };
  if (excludeUserId) {
    userQuery.user_id = { $ne: excludeUserId };
  }
  const otherUser = await User.findOne(userQuery).lean();
  if (otherUser) {
    // Find which RFID collided to provide a precise error
    const colliding = (otherUser.rfid_cards || []).find((id) => normalized.includes(String(id).trim()));
    const id = colliding || normalized[0];
    return { ok: false, message: `RFID "${id}" is already assigned to another user` };
  }

  // Check guest cards in a single query using $in
  const guestCard = await GuestCard.findOne({ card_id: { $in: normalized } }).lean();
  if (guestCard) {
    const id = normalized.find((rfid) => String(guestCard.card_id).trim() === rfid) || normalized[0];
    return { ok: false, message: `RFID "${id}" is already registered as a guest card` };
  }

  return { ok: true };
}

/**
 * Check that a single card_id (guest card) is not used by any user's rfid_cards.
 * @param {string} cardId - GuestCard card_id
 * @returns {Promise<{ ok: true } | { ok: false, message: string }>}
 */
async function checkGuestCardIdUniqueness(cardId) {
  const id = String(cardId).trim();
  if (!id) return { ok: true };
  const user = await User.findOne({ rfid_cards: id }).lean();
  if (user) {
    return { ok: false, message: `Card ID "${id}" is already assigned to a user's RFID card` };
  }
  return { ok: true };
}

module.exports = {
  checkRfidCardsUniqueness,
  checkGuestCardIdUniqueness
};
