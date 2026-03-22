const User = require('../models/User');
const SessionService = require('../services/SessionService');

/**
 * Membership/history access guard for /api/sessions.
 *
 * - Admin and kiosk roles are always allowed (they operate staff tools).
 * - Other roles (e.g. mobile "user") may access session history if either:
 *   - Active membership (SessionService.isMembershipActive), or
 *   - At least one RFID card (only issued with membership — retained after expiry).
 *
 * If the user does not meet these conditions, the middleware returns 403 with a
 * clear, feature-specific error code so the mobile app can show the right UX.
 */
async function memberHistoryGuard(req, res, next) {
  try {
    const role = req.user && req.user.role;
    // Staff and kiosks are not gated by membership here.
    if (role === 'admin' || role === 'kiosk') {
      return next();
    }

    const userId = req.user && req.user.id;
    if (!userId) {
      return res.status(401).json({
        message: 'Unauthorized',
        code: 'AUTH_REQUIRED'
      });
    }

    const user = await User.findOne({ user_id: userId }).lean();
    if (!user) {
      return res.status(401).json({
        message: 'User not found',
        code: 'AUTH_REQUIRED'
      });
    }

    const hasActiveMembership = SessionService.isMembershipActive(user);
    const hasRfidCard = Array.isArray(user.rfid_cards) && user.rfid_cards.length > 0;

    if (hasActiveMembership || hasRfidCard) {
      return next();
    }

    return res.status(403).json({
      message:
        'History and receipts are available after you purchase membership (or if you still have your member RFID from a past plan).',
      code: 'MEMBERSHIP_REQUIRED_FOR_HISTORY'
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = memberHistoryGuard;

