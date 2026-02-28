/**
 * User CRUD, grant-membership, and assign-rfid. See docs/ai/implementation/feature-users-membership-rfid.md.
 */
const User = require("../models/User");
const Membership = require("../models/Membership");
const MembershipCard = require("../models/MembershipCard");
const { checkRfidCardsUniqueness } = require("../lib/rfidUniqueness");
const auditLog = require("../lib/auditLog");

/** Allowed fields for POST /users (create). membership_plan and rfid_cards are not writable here; use grant-membership and assign-rfid. */
const CREATE_ALLOWED = ["profile", "user_name", "password", "guest_type"];
/** Allowed fields for PUT /users/:uid (update). Same restriction. */
const UPDATE_ALLOWED = ["profile", "user_name", "password", "guest_type"];

function pick(obj, keys) {
  const out = {};
  for (const k of keys) {
    if (obj && Object.prototype.hasOwnProperty.call(obj, k)) out[k] = obj[k];
  }
  return out;
}

const listUsers = async (req, res) => {
  try {
    console.log(`${req.method} ${req.originalUrl}`);
    const users = await User.find().lean();
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch users", details: String(err) });
  }
};

const createUser = async (req, res) => {
  try {
    console.log(`${req.method} ${req.originalUrl}`);
    const raw = req.body || {};
    if (raw.membership_plan != null || (raw.rfid_cards != null && raw.rfid_cards.length > 0)) {
      return res.status(400).json({
        error: "membership_plan and rfid_cards cannot be set here. Use POST /users/:uid/grant-membership and POST /users/:uid/assign-rfid (admin only).",
      });
    }
    const payload = pick(raw, CREATE_ALLOWED);
    const created = await User.create(payload);
    const createdPlain = created && typeof created.toObject === 'function' ? created.toObject() : { ...created };
    await auditLog.record(req, 'create', 'user', null, createdPlain);
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: "Failed to create user", details: String(err) });
  }
};

const getUserByUID = async (req, res) => {
  try {
    console.log(`${req.method} ${req.originalUrl}`);
    const { uid } = req.params;
    const user = await User.findOne({ user_id: uid }).lean();
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json(user);
  } catch (err) {
    res.status(400).json({ error: "Failed to fetch user by UID", details: String(err) });
  }
};

const updateUserByUID = async (req, res) => {
  try {
    console.log(`${req.method} ${req.originalUrl}`);
    const { uid } = req.params;
    const raw = req.body || {};
    if (raw.membership_plan != null || raw.rfid_cards != null) {
      return res.status(400).json({
        error: "membership_plan and rfid_cards cannot be updated here. Use POST /users/:uid/grant-membership and POST /users/:uid/assign-rfid (admin only).",
      });
    }
    const updates = pick(raw, UPDATE_ALLOWED);

    const user = await User.findOne({ user_id: uid });
    if (!user) return res.status(404).json({ error: "User not found" });

    const oldPlain = user && typeof user.toObject === 'function' ? user.toObject() : { ...user };
    user.set(updates);
    const saved = await user.save();
    const newPlain = saved && typeof saved.toObject === 'function' ? saved.toObject() : { ...saved };
    await auditLog.record(req, 'update', 'user', oldPlain, newPlain);
    res.json(saved);
  } catch (err) {
    res.status(400).json({ error: "Failed to update user by UID", details: String(err) });
  }
};

const deleteUserByUID = async (req, res) => {
  try {
    console.log(`${req.method} ${req.originalUrl}`);
    const { uid } = req.params;
    const deleted = await User.findOneAndDelete({ user_id: uid });
    if (!deleted) return res.status(404).json({ error: "User not found" });
    const deletedPlain = deleted && typeof deleted.toObject === 'function' ? deleted.toObject() : { ...deleted };
    await auditLog.record(req, 'delete', 'user', deletedPlain, null);
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: "Failed to delete user by UID", details: String(err) });
  }
};

/** Admin only. Grant a membership plan to a user (e.g. after purchase). Body: { plan, start_date?, end_date? }. plan = Membership _id or membership_id.
 * If the user does not yet have any RFID card, an RFID is auto-generated and assigned (still keeping manual assign-rfid for lost-card flows).
 */
const grantMembership = async (req, res) => {
  try {
    const { uid } = req.params;
    const { plan, start_date, end_date, rfid } = req.body || {};
    if (!plan) {
      return res.status(400).json({ error: "plan is required (Membership _id or membership_id)" });
    }
    const user = await User.findOne({ user_id: uid });
    if (!user) return res.status(404).json({ error: "User not found" });
    const oldPlain = user && typeof user.toObject === "function" ? user.toObject() : { ...user };
    const hadRfidBefore = Array.isArray(user.rfid_cards) && user.rfid_cards.length > 0;
    const membership = await Membership.findOne({
      $or: [{ _id: plan }, { membership_id: plan }],
    });
    if (!membership) {
      return res.status(404).json({ error: "Membership plan not found" });
    }
    user.membership_plan = {
      status: "yes",
      plan: membership._id,
      start_date: start_date ? new Date(start_date) : new Date(),
      end_date: end_date ? new Date(end_date) : undefined,
    };

    const trimmedRfid = typeof rfid === "string" ? rfid.trim() : "";

    if (trimmedRfid) {
      // Option A: use a physical membership card from the pool when provided.
      const card = await MembershipCard.findOne({ card_id: trimmedRfid });
      if (!card) {
        return res.status(400).json({ error: "Unknown membership card RFID" });
      }
      if (card.status !== "available") {
        return res.status(400).json({ error: "Membership card is not available" });
      }

      const check = await checkRfidCardsUniqueness([trimmedRfid], { excludeUserId: uid });
      if (!check.ok) {
        return res.status(400).json({ error: check.message });
      }

      if (!Array.isArray(user.rfid_cards)) user.rfid_cards = [];
      if (!user.rfid_cards.includes(trimmedRfid)) {
        user.rfid_cards.push(trimmedRfid);
      }

      card.status = "assigned";
      card.assigned_user_id = uid;
      await card.save();
    } else if (!hadRfidBefore) {
      // Fallback: auto-assign an RFID only if the user had none before and no physical card was provided.
      if (!Array.isArray(user.rfid_cards)) user.rfid_cards = [];
      let autoRfid = null;
      for (let i = 0; i < 5; i++) {
        const candidate = `RFID-${uid}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        const check = await checkRfidCardsUniqueness([candidate], { excludeUserId: uid });
        if (check.ok) {
          autoRfid = candidate;
          break;
        }
      }
      if (!autoRfid) {
        return res.status(500).json({ error: "Failed to generate unique RFID for user" });
      }
      user.rfid_cards.push(autoRfid);
    }

    await user.save();
    const newPlain = user && typeof user.toObject === "function" ? user.toObject() : { ...user };
    await auditLog.record(req, "update", "user", oldPlain, newPlain);
    res.json(user);
  } catch (err) {
    res.status(400).json({ error: "Failed to grant membership", details: String(err) });
  }
};

/** Admin only. Assign an RFID card to a user (e.g. after membership + card issuance). Body: { rfid }. Uniqueness enforced. */
const assignRfid = async (req, res) => {
  try {
    const { uid } = req.params;
    const { rfid } = req.body || {};
    const id = typeof rfid === "string" ? rfid.trim() : "";
    if (!id) {
      return res.status(400).json({ error: "rfid is required" });
    }
    const user = await User.findOne({ user_id: uid });
    if (!user) return res.status(404).json({ error: "User not found" });
    const check = await checkRfidCardsUniqueness([id], { excludeUserId: uid });
    if (!check.ok) {
      return res.status(400).json({ error: check.message });
    }
    if (!Array.isArray(user.rfid_cards)) user.rfid_cards = [];
    if (user.rfid_cards.includes(id)) {
      return res.status(200).json(user);
    }
    const oldPlain = user && typeof user.toObject === "function" ? user.toObject() : { ...user };
    user.rfid_cards.push(id);
    await user.save();
    const newPlain = user && typeof user.toObject === "function" ? user.toObject() : { ...user };
    await auditLog.record(req, "update", "user", oldPlain, newPlain);
    res.json(user);
  } catch (err) {
    res.status(400).json({ error: "Failed to assign RFID", details: String(err) });
  }
};

module.exports = {
  listUsers,
  createUser,
  getUserByUID,
  updateUserByUID,
  deleteUserByUID,
  grantMembership,
  assignRfid,
};


