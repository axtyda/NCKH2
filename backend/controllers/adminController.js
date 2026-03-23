const Admin = require("../models/Admin");
const User = require("../models/User");
const MembershipCard = require("../models/MembershipCard");
const GuestCard = require("../models/GuestCard");
const Session = require("../models/Session");
const Lot = require("../models/Lot");
const Transaction = require("../models/Transaction");
const SessionService = require("../services/SessionService");
const jwt = require("jsonwebtoken");
const auditLog = require("../lib/auditLog");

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

    const configService = require('../services/configService');
    const secret = configService.get('jwt_secret');
    if (!secret) {
      return res.status(500).json({ success: false, message: "Server misconfiguration" });
    }
    const token = jwt.sign(
      { sub: admin.admin_id, role: "admin", super_admin: admin.super_admin },
      secret,
      { expiresIn: "1h", algorithm: "HS256" }
    );

    res.json({ success: true, message: "Login successful", data: { ...data, token } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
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
      activeSessionsDocs,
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
      // Ongoing sessions for estimation
      Session.find({ status: "ongoing", "membership_covered_at_entry": { $ne: true } }),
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
