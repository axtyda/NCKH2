const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const User = require("../models/User");
const RefreshToken = require("../models/RefreshToken");
const configService = require("../services/configService");
const logger = require("../lib/logger");

/**
 * Normalize login query from possible identifiers.
 * Preference order: email → phone → user_name.
 */
function buildLoginQuery(body = {}) {
  const { email, phone, user_name } = body;

  if (email) {
    return { "profile.email": String(email).toLowerCase().trim() };
  }

  if (phone !== undefined && phone !== null && phone !== "") {
    // Stored as Number in profile.phone; accept string or number from client
    const numericPhone = Number(phone);
    if (!Number.isNaN(numericPhone)) {
      return { "profile.phone": numericPhone };
    }
  }

  if (user_name) {
    return { user_name: String(user_name).trim() };
  }

  return null;
}

function createUserAccessToken(user) {
  const secret = configService.get("jwt_secret");
  if (!secret) {
    throw new Error("Missing jwt_secret config");
  }

  const minutes = configService.get("user_access_token_ttl_minutes");
  const expiresIn = typeof minutes === "number" && minutes > 0 ? `${minutes}m` : "60m";

  const payload = {
    sub: user.user_id,
    role: "user",
  };

  return jwt.sign(payload, secret, {
    expiresIn,
    algorithm: "HS256",
  });
}

async function createUserRefreshToken(user) {
  const rawToken = crypto.randomBytes(48).toString("base64url");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");

  const days = configService.get("user_refresh_token_ttl_days");
  const ttlDays = typeof days === "number" && days > 0 ? days : 30;
  const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

  await RefreshToken.create({
    user_id: user.user_id,
    token_hash: tokenHash,
    expires_at: expiresAt,
  });

  return { refreshToken: rawToken, expiresAt };
}

/**
 * POST /api/auth/register
 * Body: { user_name, password, profile: { email, phone?, ... }, guest_type? }
 */
exports.register = async (req, res) => {
  try {
    const { user_name, password, profile, guest_type } = req.body || {};

    if (!user_name || !password || !profile || !profile.email) {
      return res.status(400).json({
        success: false,
        message: "user_name, password and profile.email are required",
      });
    }

    const normalizedUserName = String(user_name).trim();
    const normalizedEmail = String(profile.email).toLowerCase().trim();

    // Basic duplicate checks for friendlier errors (unique indexes still enforce at DB level)
    const existingByUserName = await User.findOne({ user_name: normalizedUserName });
    if (existingByUserName) {
      return res
        .status(409)
        .json({ success: false, message: "Username already in use" });
    }

    const existingByEmail = await User.findOne({ "profile.email": normalizedEmail });
    if (existingByEmail) {
      return res
        .status(409)
        .json({ success: false, message: "Email already in use" });
    }

    const user = new User({
      user_name: normalizedUserName,
      password,
      guest_type,
      profile: {
        ...profile,
        email: normalizedEmail,
      },
    });

    await user.save();

    const accessToken = createUserAccessToken(user);
    const { refreshToken } = await createUserRefreshToken(user);
    const data = user.toObject ? user.toObject() : { ...user };
    delete data.password;

    logger.info("auth.register.success", {
      userId: user.user_id,
      userName: user.user_name,
      email: normalizedEmail,
      method: req.method,
      path: req.originalUrl,
      requestId: req.id,
    });

    return res.status(201).json({
      success: true,
      message: "Register successful",
      data: { user: data, token: accessToken, accessToken, refreshToken },
    });
  } catch (err) {
    // Handle duplicate key and validation errors gracefully
    if (err && err.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "User already exists",
        details: err.keyValue,
      });
    }

    logger.error("auth.register.error", {
      err: err.message,
      stack: err.stack,
      method: req.method,
      path: req.originalUrl,
      requestId: req.id,
    });

    return res.status(500).json({
      success: false,
      message: "Failed to register user",
      details: String(err.message || err),
    });
  }
};

/**
 * POST /api/auth/login
 * Body: { email? | phone? | user_name?, password }
 */
exports.login = async (req, res) => {
  try {
    const { password } = req.body || {};
    if (!password) {
      return res
        .status(400)
        .json({ success: false, message: "Password required" });
    }

    const query = buildLoginQuery(req.body);
    if (!query) {
      return res.status(400).json({
        success: false,
        message: "At least one identifier (email, phone, user_name) is required",
      });
    }

    const user = await User.findOne(query);
    if (!user) {
      // Do not leak which identifier was wrong
      logger.warn("auth.login.invalid_user", {
        query,
        method: req.method,
        path: req.originalUrl,
        requestId: req.id,
      });
      return res
        .status(401)
        .json({ success: false, message: "Invalid credentials" });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      logger.warn("auth.login.invalid_password", {
        userId: user.user_id,
        userName: user.user_name,
        method: req.method,
        path: req.originalUrl,
        requestId: req.id,
      });
      return res
        .status(401)
        .json({ success: false, message: "Invalid credentials" });
    }

    const accessToken = createUserAccessToken(user);
    const { refreshToken } = await createUserRefreshToken(user);
    const data = user.toObject ? user.toObject() : { ...user };
    delete data.password;

    logger.info("auth.login.success", {
      userId: user.user_id,
      userName: user.user_name,
      method: req.method,
      path: req.originalUrl,
      requestId: req.id,
    });

    return res.json({
      success: true,
      message: "Login successful",
      data: { user: data, token: accessToken, accessToken, refreshToken },
    });
  } catch (err) {
    logger.error("auth.login.error", {
      err: err.message,
      stack: err.stack,
      method: req.method,
      path: req.originalUrl,
      requestId: req.id,
    });

    return res.status(500).json({
      success: false,
      message: "Failed to login",
      details: String(err.message || err),
    });
  }
};

/**
 * POST /api/auth/refresh
 * Body: { refreshToken }
 */
exports.refresh = async (req, res) => {
  const { refreshToken } = req.body || {};

  if (!refreshToken) {
    return res.status(400).json({
      success: false,
      message: "refreshToken is required",
    });
  }

  try {
    const tokenHash = crypto.createHash("sha256").update(refreshToken).digest("hex");

    const record = await RefreshToken.findOne({ token_hash: tokenHash });
    if (!record) {
      logger.warn("auth.refresh.invalid_token", {
        method: req.method,
        path: req.originalUrl,
        requestId: req.id,
      });
      return res.status(401).json({
        success: false,
        message: "Invalid refresh token",
      });
    }

    if (record.revoked_at || record.expires_at <= new Date()) {
      logger.warn("auth.refresh.expired_or_revoked", {
        userId: record.user_id,
        method: req.method,
        path: req.originalUrl,
        requestId: req.id,
      });
      return res.status(401).json({
        success: false,
        message: "Refresh token expired",
      });
    }

    const user = await User.findOne({ user_id: record.user_id });
    if (!user) {
      logger.warn("auth.refresh.user_not_found", {
        userId: record.user_id,
        method: req.method,
        path: req.originalUrl,
        requestId: req.id,
      });
      return res.status(401).json({
        success: false,
        message: "Invalid refresh token",
      });
    }

    // Rotate refresh token: revoke old and issue a new one
    record.revoked_at = new Date();
    await record.save();

    const accessToken = createUserAccessToken(user);
    const { refreshToken: newRefreshToken } = await createUserRefreshToken(user);

    const data = user.toObject ? user.toObject() : { ...user };
    delete data.password;

    logger.info("auth.refresh.success", {
      userId: user.user_id,
      userName: user.user_name,
      method: req.method,
      path: req.originalUrl,
      requestId: req.id,
    });

    return res.json({
      success: true,
      message: "Token refreshed",
      data: {
        user: data,
        token: accessToken,
        accessToken,
        refreshToken: newRefreshToken,
      },
    });
  } catch (err) {
    logger.error("auth.refresh.error", {
      err: err.message,
      stack: err.stack,
      method: req.method,
      path: req.originalUrl,
      requestId: req.id,
    });

    return res.status(500).json({
      success: false,
      message: "Failed to refresh token",
      details: String(err.message || err),
    });
  }
};


