/**
 * User CRUD, grant-membership, and assign-rfid. See docs/ai/implementation/feature-users-membership-rfid.md.
 */
const User = require("../models/User");
const Membership = require("../models/Membership");
const MembershipCard = require("../models/MembershipCard");
const Transaction = require("../models/Transaction");
const { checkRfidCardsUniqueness } = require("../lib/rfidUniqueness");
const auditLog = require("../lib/auditLog");

/** Allowed fields for POST /users (create). membership_plan and rfid_cards are not writable here; use grant-membership and assign-rfid. */
const CREATE_ALLOWED = ["profile", "user_name", "password", "guest_type"];
/** Allowed fields for PUT /users/:uid when admin (full update). */
const UPDATE_ALLOWED = ["profile", "user_name", "password", "guest_type"];
/** Self-update allowlist: profile subset, password (with current_password check), preferences. No user_name, membership_plan, rfid_cards, guest_type. */
const SELF_UPDATE_ALLOWED = ["profile", "password", "preferences"];
/** When self-updating, only these profile keys are accepted; others (e.g. address, sex, date_of_birth) are ignored. */
const SELF_PROFILE_KEYS = ["full_name", "email", "phone"];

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
    // Never return password/hash to client
    const { password, ...safe } = user;
    res.json(safe);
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

    const isSelf = req.user && req.user.id === uid;
    const allowedKeys = isSelf ? SELF_UPDATE_ALLOWED : UPDATE_ALLOWED;
    let updates = pick(raw, allowedKeys);

    const user = await User.findOne({ user_id: uid });
    if (!user) return res.status(404).json({ error: "User not found" });

    // Self-update: restrict profile to editable subset (merge so we don't wipe address, sex, date_of_birth)
    if (isSelf && updates.profile != null && typeof updates.profile === "object") {
      const allowedProfile = pick(updates.profile, SELF_PROFILE_KEYS);
      const existing = user.profile && typeof user.profile.toObject === "function" ? user.profile.toObject() : (user.profile || {});
      updates.profile = { ...existing, ...allowedProfile };
    }

    // Self-update: require current_password when changing password
    if (isSelf && updates.password != null) {
      const currentPassword = raw.current_password;
      if (!currentPassword || typeof currentPassword !== "string") {
        return res.status(400).json({ error: "current_password is required to change password" });
      }
      const match = await user.comparePassword(currentPassword);
      if (!match) {
        return res.status(400).json({ error: "Current password is incorrect" });
      }
    }

    const oldPlain = user && typeof user.toObject === 'function' ? user.toObject() : { ...user };
    user.set(updates);
    const saved = await user.save();
    const newPlain = saved && typeof saved.toObject === 'function' ? saved.toObject() : { ...saved };
    await auditLog.record(req, 'update', 'user', oldPlain, newPlain);
    const { password: _p, ...safe } = saved.toObject ? saved.toObject() : saved;
    res.json(safe);
  } catch (err) {
    res.status(400).json({ error: "Failed to update user by UID", details: String(err) });
  }
};

const deleteUserByUID = async (req, res) => {
  try {
    console.log(`${req.method} ${req.originalUrl}`);
    const { uid } = req.params;

    // 1. Giải phóng các thẻ vật lý đang gán cho user này
    await MembershipCard.updateMany(
      { assigned_user_id: uid },
      { $set: { status: "available", assigned_user_id: "" } }
    );

    // 2. Xóa user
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

    // Create a transaction record for the membership purchase
    try {
      await Transaction.create({
        type: "membership",
        amount: membership.stat.price,
        currency: "VND",
        user_id: uid,
        reference_id: membership.membership_id,
        description: `Bán gói: ${membership.name} cho user ${uid}`,
        status: "completed"
      });
    } catch (txnErr) {
      console.error("Failed to create membership transaction:", txnErr);
      // We don't fail the whole request if transaction recording fails
    }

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

/** Admin only. Revoke a membership plan from a user. */
const revokeMembership = async (req, res) => {
  try {
    const { uid } = req.params;
    const user = await User.findOne({ user_id: uid });
    if (!user) return res.status(404).json({ error: "User not found" });

    const oldPlain = user && typeof user.toObject === "function" ? user.toObject() : { ...user };
    
    // 1. Tìm tất cả các thẻ vật lý đang gán cho user này (cả MembershipCard)
    const assignedCards = await MembershipCard.find({ assigned_user_id: uid });
    const assignedCardIds = assignedCards.map(c => c.card_id);
    
    // Giải phóng thẻ trong kho
    if (assignedCards.length > 0) {
      await MembershipCard.updateMany(
        { assigned_user_id: uid },
        { 
          $set: { 
            status: "available", 
            assigned_user_id: "" // Sử dụng chuỗi rỗng thay vì null cho field String
          } 
        }
      );
    }

    // 2. Cập nhật mảng rfid_cards của User
    if (Array.isArray(user.rfid_cards)) {
      // Loại bỏ các thẻ vật lý vừa thu hồi
      user.rfid_cards = user.rfid_cards.filter(id => !assignedCardIds.includes(id));
      
      // Loại bỏ các thẻ RFID "ảo" đã sinh khi cấp gói
      user.rfid_cards = user.rfid_cards.filter(id => !id.startsWith(`RFID-${uid}-`));
      
      // Đánh dấu mảng đã thay đổi để Mongoose save chính xác
      user.markModified('rfid_cards');
    }

    // 3. Reset membership plan
    user.membership_plan = {
      status: "no",
      plan: null,
      start_date: null,
      end_date: null,
    };
    user.markModified('membership_plan');

    await user.save();
    
    const newPlain = user && typeof user.toObject === "function" ? user.toObject() : { ...user };
    await auditLog.record(req, "revoke_membership", "user", oldPlain, newPlain);
    
    res.json(user);
  } catch (err) {
    res.status(400).json({ error: "Failed to revoke membership", details: String(err) });
  }
};

module.exports = {
  listUsers,
  createUser,
  getUserByUID,
  updateUserByUID,
  deleteUserByUID,
  grantMembership,
  revokeMembership,
  assignRfid,
};


