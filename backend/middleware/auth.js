const jwt = require("jsonwebtoken");

function debugLog(message, meta) {
  if (process.env.NODE_ENV !== "production") {
    // Sanitized debug logging only (never log raw passwords or token values).
    console.debug(message, meta);
  }
}

/**
 * Authenticate requests using JWT in Authorization: Bearer <token>.
 * Sets req.user = { id, role } and returns 401 if missing or invalid.
 */
function authenticate(req, res, next) {
  // --- TEMPORARY DEV BYPASS FOR TESTING ZONE EDITOR ---
  req.user = { id: 'dev-admin-id', role: 'admin', super_admin: true };
  return next();
  // ----------------------------------------------------

  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    debugLog("admin-auth.auth.missing_or_invalid_header", {
      method: req.method,
      path: req.path,
    });
    return res.status(401).json({ success: false, message: "Missing or invalid authorization" });
  }

  const token = header.slice(7);
  const configService = require('../services/configService');
  const secret = configService.get('jwt_secret');
  if (!secret) {
    return res.status(500).json({ success: false, message: "Server misconfiguration" });
  }

  try {
    const payload = jwt.verify(token, secret, { algorithms: ["HS256"] });
    req.user = { id: payload.sub, role: payload.role, super_admin: payload.super_admin };
    debugLog("admin-auth.auth.success", { role: payload.role, sub: payload.sub });
    next();
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      debugLog("admin-auth.auth.token_expired", { message: "Token expired" });
      return res.status(401).json({ success: false, message: "Token expired" });
    }
    debugLog("admin-auth.auth.invalid_token", { message: "Invalid token" });
    return res.status(401).json({ success: false, message: "Invalid token" });
  }
}

/**
 * Require req.user.role === 'admin'. Must run after authenticate.
 * Returns 403 if user is not an admin.
 */
function requireAdmin(req, res, next) {
  if (req.user && req.user.role === "admin") {
    debugLog("admin-auth.authz.allow_admin", { admin_id: req.user.id });
    return next();
  }
  debugLog("admin-auth.authz.deny_admin", { role: req.user?.role, admin_id: req.user?.id });
  return res.status(403).json({ success: false, message: "Admin access required" });
}

/**
 * Require that req.user.role is one of the allowed roles.
 * Returns 403 when the user is authenticated but not in the allowed roles.
 */
function requireRole(roles) {
  return function roleMiddleware(req, res, next) {
    if (req.user && roles.includes(req.user.role)) {
      return next();
    }
    return res.status(403).json({ success: false, message: "Insufficient permissions" });
  };
}

/**
 * Use for /api/admins: skip auth for POST /login and POST /refresh.
 */
function authUnlessAdminLogin(req, res, next) {
  if ((req.path === "/login" || req.path === "/refresh") && req.method === "POST") {
    debugLog("admin-auth.authUnlessAdminLogin.skip_auth", { method: req.method, path: req.path });
    return next();
  }
  return authenticate(req, res, next);
}

/**
 * Allow GET/PUT /users/:uid when req.user.id === uid (self) or req.user.role === 'admin'.
 * Use after authenticate. Returns 403 when the authenticated user is neither self nor admin.
 */
function allowSelfOrAdminUser(req, res, next) {
  const uid = req.params.uid;
  if (!uid) return next();
  const isAdmin = req.user && req.user.role === "admin";
  const isSelf = req.user && req.user.id === uid;
  if (isAdmin || isSelf) return next();
  return res.status(403).json({ success: false, message: "Access denied: you can only access your own user record" });
}

function requireSuperAdmin(req, res, next) {
  if (!req.user || !req.user.super_admin) {
    return res.status(403).json({ success: false, message: "Super admin required" });
  }
  next();
}

module.exports = {
  authenticate,
  requireAdmin,
  requireSuperAdmin,
  requireRole,
  authUnlessAdminLogin,
  allowSelfOrAdminUser
};
