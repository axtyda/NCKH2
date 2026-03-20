/**
 * CardController.js
 * Handles registration of both Membership Cards and Guest Cards
 * from RFID scanner input.
 */
const GuestCard = require('../models/GuestCard');
const MembershipCard = require('../models/MembershipCard');
const User = require('../models/User');
const Membership = require('../models/Membership');
const { checkRfidCardsUniqueness } = require('../lib/rfidUniqueness');
const auditLog = require('../lib/auditLog');

/**
 * POST /api/cards/register
 * Register a scanned RFID card as either a guest card or a membership card.
 * 
 * Body for guest card:
 *   { rfid: string, card_type: 'guest', lot_id: string, description?: string }
 * 
 * Body for membership card:
 *   { rfid: string, card_type: 'membership', lot_id: string, user_id: string, plan: string, start_date?: string }
 */
const registerCard = async (req, res) => {
  try {
    const { rfid, card_type, lot_id, description, user_id, plan, start_date } = req.body || {};

    // Basic validation
    if (!rfid || typeof rfid !== 'string' || !rfid.trim()) {
      return res.status(400).json({ message: 'rfid is required' });
    }
    if (!card_type || !['guest', 'membership'].includes(card_type)) {
      return res.status(400).json({ message: 'card_type must be guest or membership' });
    }
    if (!lot_id) {
      return res.status(400).json({ message: 'lot_id is required' });
    }

    const trimmedRfid = rfid.trim();

    // Check uniqueness across all card collections
    const unique = await checkRfidCardsUniqueness([trimmedRfid], {});
    if (!unique.ok) {
      return res.status(409).json({ message: `Thẻ RFID này đã được đăng ký: ${unique.message}` });
    }

    if (card_type === 'guest') {
      // Register as GuestCard
      const existing = await GuestCard.findOne({ card_id: trimmedRfid });
      if (existing) {
        return res.status(409).json({ message: 'Thẻ khách này đã tồn tại trong hệ thống' });
      }

      const newCard = await GuestCard.create({
        card_id: trimmedRfid,
        status: 'active',
        description: description || `Thẻ khách - Bãi xe ${lot_id}`,
      });

      await auditLog.record(req, 'create', 'guest_card', null, newCard.toObject());

      return res.status(201).json({
        message: 'Đăng ký thẻ khách thành công',
        data: { card_type: 'guest', card: newCard },
      });
    }

    // card_type === 'membership'
    if (!user_id) {
      return res.status(400).json({ message: 'user_id là bắt buộc cho thẻ thành viên' });
    }
    if (!plan) {
      return res.status(400).json({ message: 'plan (Membership plan ID) là bắt buộc cho thẻ thành viên' });
    }

    const user = await User.findOne({ user_id });
    if (!user) {
      return res.status(404).json({ message: 'Không tìm thấy người dùng' });
    }

    const membership = await Membership.findOne({
      $or: [{ _id: plan }, { membership_id: plan }],
    });
    if (!membership) {
      return res.status(404).json({ message: 'Không tìm thấy gói membership' });
    }

    // Create the physical membership card record
    const existingCard = await MembershipCard.findOne({ card_id: trimmedRfid });
    if (existingCard) {
      if (existingCard.status !== 'available') {
        return res.status(409).json({ message: 'Thẻ RFID này đã được gán cho người dùng khác' });
      }
    } else {
      // Auto-create the MembershipCard record since we just scanned a new physical card
      await MembershipCard.create({
        card_id: trimmedRfid,
        status: 'available',
        lot_id,
        metadata: { registered_via: 'rfid_scan' },
      });
    }

    // Now grant membership and link the card
    const oldPlain = user.toObject();

    user.membership_plan = {
      status: 'yes',
      plan: membership._id,
      start_date: start_date ? new Date(start_date) : new Date(),
    };

    if (!Array.isArray(user.rfid_cards)) user.rfid_cards = [];
    if (!user.rfid_cards.includes(trimmedRfid)) {
      user.rfid_cards.push(trimmedRfid);
    }

    await user.save();

    // Mark card as assigned
    await MembershipCard.findOneAndUpdate(
      { card_id: trimmedRfid },
      { status: 'assigned', assigned_user_id: user_id, lot_id }
    );

    const newPlain = user.toObject();
    await auditLog.record(req, 'update', 'user', oldPlain, newPlain);

    return res.status(201).json({
      message: 'Đăng ký thẻ thành viên thành công',
      data: {
        card_type: 'membership',
        rfid: trimmedRfid,
        user_id,
        plan: membership.name,
      },
    });
  } catch (err) {
    console.error('registerCard error:', err);
    return res.status(500).json({ message: 'Lỗi server khi đăng ký thẻ', error: err.message });
  }
};

/**
 * GET /api/cards/guest — list all guest cards
 */
const listGuestCards = async (req, res) => {
  try {
    const cards = await GuestCard.find().sort({ created_at: -1 }).lean();
    return res.status(200).json({ message: 'Guest cards retrieved', data: cards });
  } catch (err) {
    return res.status(500).json({ message: 'Error listing guest cards', error: err.message });
  }
};

/**
 * GET /api/cards/membership — list all membership cards
 */
const listMembershipCards = async (req, res) => {
  try {
    const cards = await MembershipCard.find().sort({ created_at: -1 }).lean();
    return res.status(200).json({ message: 'Membership cards retrieved', data: cards });
  } catch (err) {
    return res.status(500).json({ message: 'Error listing membership cards', error: err.message });
  }
};

module.exports = { registerCard, listGuestCards, listMembershipCards };
