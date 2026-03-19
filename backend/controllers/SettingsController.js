const User = require("../models/User");
const Admin = require("../models/Admin");

const ALLOWED_THEMES = new Set(["light", "dark", "system"]);

function toSettingsPayload(userDoc) {
  const theme = userDoc?.preferences?.theme || "system";
  return { theme };
}

async function getMySettings(req, res) {
  try {
    const uid = req.user?.id;
    const role = req.user?.role;
    if (!uid) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const model = role === "admin" ? Admin : User;
    const query = role === "admin" ? { admin_id: uid } : { user_id: uid };
    const account = await model.findOne(query).lean();
    if (!account) {
      return res.status(404).json({
        success: false,
        message: role === "admin" ? "Admin not found" : "User not found",
      });
    }

    return res.json({ success: true, data: toSettingsPayload(account) });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Failed to load settings", details: String(err.message || err) });
  }
}

async function updateMySettings(req, res) {
  try {
    const uid = req.user?.id;
    const role = req.user?.role;
    if (!uid) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const { theme } = req.body || {};
    if (!ALLOWED_THEMES.has(theme)) {
      return res.status(400).json({
        success: false,
        message: "Invalid theme value",
        allowed: ["light", "dark", "system"],
      });
    }

    const model = role === "admin" ? Admin : User;
    const query = role === "admin" ? { admin_id: uid } : { user_id: uid };
    const account = await model.findOne(query);
    if (!account) {
      return res.status(404).json({
        success: false,
        message: role === "admin" ? "Admin not found" : "User not found",
      });
    }

    const current = account.preferences && typeof account.preferences.toObject === "function"
      ? account.preferences.toObject()
      : (account.preferences || {});
    account.preferences = { ...current, theme };
    await account.save();

    return res.json({ success: true, data: toSettingsPayload(account) });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Failed to update settings", details: String(err.message || err) });
  }
}

module.exports = {
  getMySettings,
  updateMySettings,
};

