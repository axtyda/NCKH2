const Admin = require("../models/Admin");
const User = require("../models/User");
const MembershipCard = require("../models/MembershipCard");
const GuestCard = require("../models/GuestCard");
const Session = require("../models/Session");
const Lot = require("../models/Lot");
const Transaction = require("../models/Transaction");
const SessionService = require("../services/SessionService");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const AdminRefreshToken = require("../models/AdminRefreshToken");
const auditLog = require("../lib/auditLog");
const configService = require("../services/configService");

function debugLog(message, meta) {
  if (process.env.NODE_ENV !== "production") {
    // Sanitized debug logging only (never log raw passwords or token values).
    console.debug(message, meta);
  }
}

function createAdminAccessToken(admin) {
  const secret = configService.get("jwt_secret");
  if (!secret) {
    throw new Error("Missing jwt_secret config");
  }

  const minutes = configService.get("admin_access_token_ttl_minutes");
  const expiresIn = typeof minutes === "number" && minutes > 0 ? `${minutes}m` : "60m";

  return jwt.sign({ sub: admin.admin_id, role: "admin", super_admin: admin.super_admin }, secret, {
    expiresIn,
    algorithm: "HS256",
  });
}

async function createAdminRefreshToken(admin) {
  const rawToken = crypto.randomBytes(48).toString("base64url");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");

  const days = configService.get("admin_refresh_token_ttl_days");
  const ttlDays = typeof days === "number" && days > 0 ? days : 30;
  const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

  await AdminRefreshToken.create({
    admin_id: admin.admin_id,
    token_hash: tokenHash,
    expires_at: expiresAt,
  });

  return { refreshToken: rawToken, expiresAt };
}

// Tạo admin mới
exports.createAdmin = async (req, res) => {
  try {
    const admin = new Admin(req.body);
    await admin.save();
    const adminPlain = admin && typeof admin.toObject === "function" ? admin.toObject() : { ...admin };
    await auditLog.record(req, "create", "admin", null, adminPlain);
    res.status(201).json({ success: true, data: admin });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// Lấy tất cả admin
exports.getAdmins = async (req, res) => {
  try {
    const admins = await Admin.find();
    res.json({ success: true, data: admins });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Lấy admin theo ID
exports.getAdminById = async (req, res) => {
  try {
    const admin = await Admin.findOne({ admin_id: req.params.id });
    if (!admin)
      return res
        .status(404)
        .json({ success: false, message: "Admin not found" });
    res.json({ success: true, data: admin });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Allowed fields for update (whitelist; password is hashed via pre('save'))
const UPDATE_ALLOWED = ["profile", "user_name", "password"];

// Cập nhật admin — load document then save() so pre('save') hashes password
exports.updateAdmin = async (req, res) => {
  try {
    const admin = await Admin.findOne({ admin_id: req.params.id });
    if (!admin)
      return res
        .status(404)
        .json({ success: false, message: "Admin not found" });

    const oldPlain = admin && typeof admin.toObject === "function" ? admin.toObject() : { ...admin };
    UPDATE_ALLOWED.forEach((key) => {
      if (req.body[key] !== undefined) admin[key] = req.body[key];
    });

    await admin.save({ runValidators: true });

    const newPlain = admin && typeof admin.toObject === "function" ? admin.toObject() : { ...admin };
    await auditLog.record(req, "update", "admin", oldPlain, newPlain);

    const data = admin.toObject ? admin.toObject() : { ...admin };
    delete data.password;
    res.json({ success: true, data });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// Xóa admin
exports.deleteAdmin = async (req, res) => {
  try {
    const admin = await Admin.findOneAndDelete({ admin_id: req.params.id });
    if (!admin)
      return res
        .status(404)
        .json({ success: false, message: "Admin not found" });
    const deletedPlain = admin && typeof admin.toObject === "function" ? admin.toObject() : { ...admin };
    await auditLog.record(req, "delete", "admin", deletedPlain, null);
    res.json({ success: true, message: "Admin deleted successfully" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Login admin - accepts user_name or email
exports.loginAdmin = async (req, res) => {
  try {
    const { user_name, email, password } = req.body || {};
    debugLog("admin-auth.login.start", {
      hasUserName: Boolean(user_name),
      hasEmail: Boolean(email),
      // Avoid logging password value or token values.
    });
    if (!password)
      return res.status(400).json({ success: false, message: "Password required" });

    const admin = user_name
      ? await Admin.findOne({ user_name })
      : await Admin.findOne({ "profile.email": email });
    if (!admin)
      return res
        .status(401)
        .json({ success: false, message: "Invalid credentials" });

    const isMatch = await admin.comparePassword(password);
    if (!isMatch)
      return res
        .status(401)
        .json({ success: false, message: "Invalid credentials" });

    const data = admin.toObject ? admin.toObject() : { ...admin };
    delete data.password;

    const token = createAdminAccessToken(admin);
    const { refreshToken } = await createAdminRefreshToken(admin);

    debugLog("admin-auth.login.success", {
      admin_id: admin.admin_id,
      // Do not log accessToken/refreshToken raw values.
    });

    res.json({
      success: true,
      message: "Login successful",
      data: { ...data, token, accessToken: token, refreshToken },
    });
  } catch (err) {
    debugLog("admin-auth.login.failure", { message: err?.message || String(err) });
    res.status(500).json({ success: false, message: err.message });
  }
};

// Refresh admin session token
exports.refreshAdmin = async (req, res) => {
  const { refreshToken } = req.body || {};

  debugLog("admin-auth.refresh.start", {
    hasRefreshToken: Boolean(refreshToken),
  });

  if (!refreshToken) {
    return res.status(400).json({
      success: false,
      message: "refreshToken is required",
    });
  }

  try {
    const tokenHash = crypto.createHash("sha256").update(refreshToken).digest("hex");
    const record = await AdminRefreshToken.findOne({ token_hash: tokenHash });
    if (!record) {
      debugLog("admin-auth.refresh.invalid", { reason: "token_hash_not_found" });
      return res.status(401).json({
        success: false,
        message: "Invalid refresh token",
      });
    }

    if (record.revoked_at || record.expires_at <= new Date()) {
      debugLog("admin-auth.refresh.expired", {
        reason: record.revoked_at ? "revoked_at" : "expires_at",
        expires_at: record.expires_at,
      });
      return res.status(401).json({
        success: false,
        message: "Refresh token expired",
      });
    }

    const admin = await Admin.findOne({ admin_id: record.admin_id });
    if (!admin) {
      debugLog("admin-auth.refresh.invalid", { reason: "admin_not_found", admin_id: record.admin_id });
      return res.status(401).json({
        success: false,
        message: "Invalid refresh token",
      });
    }

    // Rotate refresh token
    record.revoked_at = new Date();
    await record.save();

    const accessToken = createAdminAccessToken(admin);
    const { refreshToken: newRefreshToken } = await createAdminRefreshToken(admin);
    const data = admin.toObject ? admin.toObject() : { ...admin };
    delete data.password;

    debugLog("admin-auth.refresh.success", { admin_id: admin.admin_id });

    return res.json({
      success: true,
      message: "Token refreshed",
      data: {
        ...data,
        token: accessToken,
        accessToken,
        refreshToken: newRefreshToken,
      },
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to refresh admin token",
    });
  }
};

/**
 * GET /api/admins/stats
 * Aggregates key metrics for the dashboard.
 */
exports.getDashboardStats = async (req, res) => {
  try {
    const [
      totalUsers,
      activeMembersCount,
      membershipCards,
      guestCardsCount,
      activeSessionsCount,
      lots,
      revenueToday,
      revenueWeek,
      revenueMonth,
      revenueYear,
      revenueAllTime
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ "membership_plan.status": "yes" }),
      MembershipCard.aggregate([
        { $group: { _id: "$status", count: { $sum: 1 } } }
      ]),
      GuestCard.countDocuments(),
      Session.countDocuments({ status: "ongoing" }),
      Lot.find({}, "lot_id lotName capacity ongoing_count").lean(),
      // Today's Revenue Aggregation
      Transaction.aggregate([
        {
          $match: {
            status: "completed",
            created_at: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) }
          }
        },
        {
          $group: {
            _id: "$type",
            total: { $sum: "$amount" }
          }
        }
      ]),
      // This Week's Revenue (Starting Monday)
      Transaction.aggregate([
        {
          $match: {
            status: "completed",
            created_at: { 
              $gte: (() => {
                const now = new Date();
                const day = now.getDay();
                const diff = now.getDate() - day + (day === 0 ? -6 : 1);
                return new Date(new Date(now.setDate(diff)).setHours(0, 0, 0, 0));
              })()
            }
          }
        },
        {
          $group: {
            _id: "$type",
            total: { $sum: "$amount" }
          }
        }
      ]),
      // This Month's Revenue
      Transaction.aggregate([
        {
          $match: {
            status: "completed",
            created_at: { $gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1) }
          }
        },
        {
          $group: {
            _id: "$type",
            total: { $sum: "$amount" }
          }
        }
      ]),
      // This Year's Revenue
      Transaction.aggregate([
        {
          $match: {
            status: "completed",
            created_at: { $gte: new Date(new Date().getFullYear(), 0, 1) }
          }
        },
        {
          $group: {
            _id: "$type",
            total: { $sum: "$amount" }
          }
        }
      ]),
      // All-time Revenue
      Transaction.aggregate([
        {
          $match: { status: "completed" }
        },
        {
          $group: {
            _id: "$type",
            total: { $sum: "$amount" }
          }
        }
      ])
    ]);

    const formatRevenue = (aggResults) => ({
      total: aggResults.reduce((acc, curr) => acc + Number(curr.total || 0), 0),
      membership: Number(aggResults.find(r => r._id === 'membership')?.total || 0),
      parking: Number(aggResults.find(r => r._id === 'parking')?.total || 0),
    });

    const revenueStats = {
      today: formatRevenue(revenueToday),
      week: formatRevenue(revenueWeek),
      month: formatRevenue(revenueMonth),
      year: formatRevenue(revenueYear),
      allTime: formatRevenue(revenueAllTime)
    };

    // Format card stats into a clean object
    const mTotal = membershipCards.reduce((acc, curr) => acc + curr.count, 0);
    const cardStats = {
      total: mTotal + guestCardsCount,
      membership: mTotal,
      guest: guestCardsCount,
      available: membershipCards.find(c => c._id === 'available')?.count || 0,
      assigned: membershipCards.find(c => c._id === 'assigned')?.count || 0,
      lost: membershipCards.find(c => c._id === 'lost')?.count || 0,
    };

    res.json({
      success: true,
      data: {
        users: {
          total: totalUsers,
          activeMembers: activeMembersCount,
        },
        cards: cardStats,
        sessions: {
          active: activeSessionsCount,
        },
        revenue: revenueStats,
        lots: lots.map(l => ({
          ...l,
          occupancyRate: l.capacity > 0 ? (l.ongoing_count / l.capacity) * 100 : 0
        }))
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: "Failed to fetch dashboard stats", error: err.message });
  }
};
