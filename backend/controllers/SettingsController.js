const User = require("../models/User");

const ALLOWED_THEMES = new Set(["light", "dark", "system"]);

function toSettingsPayload(userDoc) {
  const theme = userDoc?.preferences?.theme || "system";
  return { theme };
}

async function getMySettings(req, res) {
  try {
    const uid = req.user?.id;
    if (!uid) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const user = await User.findOne({ user_id: uid }).lean();
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    return res.json({ success: true, data: toSettingsPayload(user) });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Failed to load settings", details: String(err.message || err) });
  }
}

async function updateMySettings(req, res) {
  try {
    const uid = req.user?.id;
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

    const user = await User.findOne({ user_id: uid });
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const current = user.preferences && typeof user.preferences.toObject === "function"
      ? user.preferences.toObject()
      : (user.preferences || {});
    user.preferences = { ...current, theme };
    await user.save();

    return res.json({ success: true, data: toSettingsPayload(user) });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Failed to update settings", details: String(err.message || err) });
  }
}

module.exports = {
  getMySettings,
  updateMySettings,
};

