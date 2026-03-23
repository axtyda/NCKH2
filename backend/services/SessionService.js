/**
 * Session business logic: user resolution from RFID, guest bill computation.
 * Keeps controller thin and improves testability/reuse.
 * See docs/ai/implementation/knowledge-session.md and knowledge-session-controller.md.
 * Config: uses config service (rate_per_hour, default_guest_user_id, etc.).
 */
const User = require('../models/User');
const GuestCard = require('../models/GuestCard');
const GuestPayment = require('../models/GuestPayment');
const configService = require('./configService');
const { ApiError } = require('../middleware/errorHandler');

/**
 * Check if user has active membership (status yes, dates in range).
 * @param {Object} user - User doc or lean object with membership_plan
 * @param {Date} [now] - Reference time (default now)
 * @returns {boolean}
 */
function isMembershipActive(user, now = new Date()) {
  if (!user || !user.membership_plan) return false;
  const mp = user.membership_plan;
  return !!(
    mp.status === 'yes' &&
    (!mp.start_date || mp.start_date <= now) &&
    (!mp.end_date || now <= mp.end_date)
  );
}

/**
 * Resolve user from RFID: by explicit user_id, or GuestCard -> default guest, or member by rfid_cards.
 * @param {string} rfid - Card/RFID value
 * @param {{ user_id?: string }} options - Optional explicit user_id
 * @returns {Promise<import('mongoose').Document>} User document
 * @throws {ApiError} 400/404/500 for invalid or missing user
 */
async function resolveUserFromRfid(rfid, options = {}) {
  if (options.user_id) {
    const user = await User.findOne({ user_id: options.user_id });
    if (!user) throw new ApiError(404, 'Không tìm thấy người dùng');
    return user;
  }

  const gc = await GuestCard.findOne({ card_id: rfid, status: 'active' });
  if (gc) {
    const guestUserId = configService.get('default_guest_user_id');
    if (!guestUserId) {
      throw new ApiError(400, 'Lỗi hệ thống: Chưa cấu hình DEFAULT_GUEST_USER_ID');
    }
    const user = await User.findOne({ user_id: guestUserId });
    if (!user) throw new ApiError(500, 'Lỗi hệ thống: Không tìm thấy tài khoản khách mặc định');
    return user;
  }

  const user = await User.findOne({ rfid_cards: rfid });
  if (!user) throw new ApiError(400, 'Thẻ chưa được đăng ký trên hệ thống');
  if (!isMembershipActive(user)) {
    throw new ApiError(400, 'Thẻ thành viên đã hết hạn hoặc không hoạt động. Vui lòng sử dụng thẻ khách.');
  }
  return user;
}

/**
 * Resolve guest billing rate: body rate_per_hour, env RATE_PER_HOUR, or latest GuestPayment rate card.
 * @param {string} [currency] - Default VND
 * @returns {Promise<{ rate: number, currency: string }>}
 */
async function resolveGuestRate(currency = 'VND') {
  let rate = configService.get('rate_per_hour');
  if (rate > 0) return { rate, currency };

  let rateCard = await GuestPayment.findOne({ currency: 'VND', is_rate_card: true })
    .sort({ created_at: -1 })
    .lean();
  if (!rateCard) {
    rateCard = await GuestPayment.findOne({ currency: 'VND' }).sort({ created_at: -1 }).lean();
  }
  if (rateCard && rateCard.amount != null) {
    const amountNumber = Number(rateCard.amount);
    if (amountNumber > 0) {
      return { rate: amountNumber, currency: rateCard.currency || 'VND' };
    }
  }
  return { rate: 0, currency };
}

/**
 * Compute bill for a session: membership -> 0; else fixed amount or rate × hours.
 *
 * Precedence when both amount and rate_per_hour are sent (e.g. in calculate-bill body):
 * - Controlled by env BILL_PREFER_FIXED_WHEN_BOTH (default true).
 * - If true: use fixed amount (amount_source: 'fixed') when amount is provided and >= 0.
 * - If false: ignore amount and use rate_per_hour (amount_source: 'hourly' or 'rate_card').
 * So with default config, sending both { amount: 15000, rate_per_hour: 10000 } yields fixed 15000.
 *
 * @param {Object} session - Session doc with start_time, membership_covered_at_entry, user_id, bill
 * @param {{ amount?: number, rate_per_hour?: number, endTime?: Date }} options
 * @returns {Promise<{ computedAmount: number, currency: string, requirePayment: boolean }>}
 * @throws {ApiError} 400 if rate cannot be resolved and amount not provided
 */
async function computeGuestBill(session, options = {}) {
  const endTime = options.endTime || new Date();
  const startTime = session.start_time || new Date();
  const ms = Math.max(0, endTime - startTime);

  let membershipActive = session.membership_covered_at_entry === true;
  if (!membershipActive) {
    const user = await User.findOne({ user_id: session.user_id }).lean();
    membershipActive = isMembershipActive(user);
  }

  // Optional cap on how long membership can fully cover a session.
  const capHoursEnv = configService.get('max_membership_covered_hours');
  if (membershipActive && capHoursEnv > 0) {
    const durationHours = ms / (60 * 60 * 1000);
    if (durationHours > capHoursEnv) {
      membershipActive = false;
    }
  }

  if (membershipActive) {
    return {
      computedAmount: 0,
      currency: (session.bill && session.bill.currency) || 'VND',
      requirePayment: false,
      amountSource: 'membership',
      ratePerHourUsed: undefined
    };
  }

  const preferFixedWhenBoth = configService.get('bill_prefer_fixed_when_both');
  const providedAmount = Number(options.amount);
  const hasValidAmount = providedAmount >= 0 && !Number.isNaN(providedAmount);
  if (preferFixedWhenBoth && hasValidAmount) {
    return {
      computedAmount: providedAmount,
      currency: (session.bill && session.bill.currency) || 'VND',
      requirePayment: true,
      amountSource: 'fixed',
      ratePerHourUsed: undefined
    };
  }

  let rate = Number(options.rate_per_hour ?? configService.get('rate_per_hour'));
  let currency = (session.bill && session.bill.currency) || 'VND';
  let amountSource = null;
  if (rate > 0) {
    amountSource = 'hourly';
  } else {
    const resolved = await resolveGuestRate(currency);
    rate = resolved.rate;
    currency = resolved.currency;
    if (rate > 0) {
      amountSource = 'rate_card';
    }
  }

  if (!(rate > 0)) {
    throw new ApiError(
      400,
      'Provide amount or rate_per_hour (or set RATE_PER_HOUR or create GuestPayment rate card)'
    );
  }
  const hours = Math.ceil(ms / (60 * 60 * 1000));
  const computedAmount = hours * rate;
  return { computedAmount, currency, requirePayment: true, amountSource, ratePerHourUsed: rate };
}

module.exports = {
  isMembershipActive,
  resolveUserFromRfid,
  resolveGuestRate,
  computeGuestBill
};
