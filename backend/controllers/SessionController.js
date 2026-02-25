// controllers/SessionController.js
const mongoose = require('mongoose');
const Session = require('../models/Session');
const User = require('../models/User');
const Lot = require('../models/Lot');
const { parseLimit, parsePage } = require('../lib/pagination');
const logger = require('../lib/logger');
const SessionService = require('../services/SessionService');

/** Allowed sort fields for getAllSessions (user-controlled sort_by is validated against this). */
const ALLOWED_SORT_FIELDS = ['createdAt', 'updatedAt', 'start_time', 'end_time', 'session_id', 'status'];

/** Fields to exclude from list queries to reduce payload (events and media can be large). */
const LIST_SELECT_EXCLUDE = '-events -media';

// Helper: append event to session (mutates session.events)
function pushSessionEvent(session, type, payload = {}) {
  if (!session.events) session.events = [];
  session.events.push({ type, timestamp: new Date(), payload });
}

// Helper: atomically decrement lot ongoing_count (call when completing a session). Optional mongoose session for transactions.
async function decrementLotOngoingCount(lotId, mongoSession = null) {
  const opts = { new: true };
  if (mongoSession) opts.session = mongoSession;
  const lot = await Lot.findOneAndUpdate(
    { lot_id: lotId },
    { $inc: { ongoing_count: -1 } },
    opts
  );
  return lot;
}

// Helper: atomically increment lot ongoing_count only if under capacity. Returns lot or null if full.
async function incrementLotOngoingCountIfUnderCapacity(lotId) {
  const lot = await Lot.findOneAndUpdate(
    {
      lot_id: lotId,
      $expr: { $lt: [{ $ifNull: ['$ongoing_count', 0] }, '$capacity'] }
    },
    { $inc: { ongoing_count: 1 } },
    { new: true }
  );
  return lot;
}

// Helper: populate sessions array (bulk fetch users & lots by custom id fields)
async function attachUserAndLotToSessions(sessions) {
  if (!Array.isArray(sessions) || sessions.length === 0) return sessions;

  const userIds = [...new Set(sessions.map(s => s.user_id).filter(Boolean))];
  const lotIds = [...new Set(sessions.map(s => s.lot_id).filter(Boolean))];

  const [users, lots] = await Promise.all([
    userIds.length ? User.find({ user_id: { $in: userIds } }).lean() : [],
    lotIds.length ? Lot.find({ lot_id: { $in: lotIds } }).lean() : []
  ]);

  const usersById = users.reduce((acc, u) => { acc[u.user_id] = u; return acc; }, {});
  const lotsById = lots.reduce((acc, l) => { acc[l.lot_id] = l; return acc; }, {});

  return sessions.map(s => {
    const obj = s.toObject ? s.toObject() : { ...s };
    obj.user = usersById[obj.user_id] || null;
    obj.lot = lotsById[obj.lot_id] || null;
    return obj;
  });
}

// Create Session
const createSession = async (req, res, next) => {
  try {
    logger.info('Create session', { requestId: req.id, method: req.method, path: req.originalUrl });
    const sessionData = req.body || {};
    const entryMode = sessionData.entry_mode || 'auto';

    // Validate required fields common to all modes
    if (!sessionData.lot_id) {
      return res.status(400).json({ message: 'Missing lot_id' });
    }
    if (!sessionData.RFID) {
      return res.status(400).json({ message: 'Missing RFID' });
    }

    // Validate lot existence by lot_id (custom string field)
    const lot = await Lot.findOne({ lot_id: sessionData.lot_id });
    if (!lot) {
      return res.status(404).json({ message: 'Lot not found' });
    }

    let user;
    let membershipActiveAtEntry = false;

    if (entryMode === 'guest') {
      if (!sessionData.user_id) {
        return res.status(400).json({ message: 'Missing user_id for guest entry' });
      }
      user = await User.findOne({ user_id: sessionData.user_id });
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }
      membershipActiveAtEntry = false;
    } else {
      user = await SessionService.resolveUserFromRfid(sessionData.RFID, {
        user_id: sessionData.user_id
      });
      membershipActiveAtEntry = SessionService.isMembershipActive(user);
    }

    // Concurrent entry prevention: reject if user already has an ongoing session in this lot
    const existingSession = await Session.findOne({
      user_id: user.user_id,
      lot_id: lot.lot_id,
      status: 'ongoing'
    });
    if (existingSession) {
      return res.status(409).json({
        message: 'User already has an active session in this lot',
        data: { existing_session_id: existingSession.session_id }
      });
    }

    // Atomic capacity: increment lot.ongoing_count only if under capacity (prevents race condition)
    const lotAfterIncrement = await incrementLotOngoingCountIfUnderCapacity(lot.lot_id);
    if (!lotAfterIncrement) {
      return res.status(409).json({ message: 'Lot is full' });
    }

    const session = new Session({
      ...sessionData,
      user_id: user.user_id,
      lot_id: lot.lot_id,
      membership_covered_at_entry: membershipActiveAtEntry,
      // For explicit guest entry we initialise an unpaid bill in VND (aligns with guestEntry semantics)
      ...(entryMode === 'guest'
        ? { bill: { currency: 'VND', status: 'unpaid', amount: 0 } }
        : {}),
      events: [{ type: 'entry', timestamp: new Date(), payload: { gate_id: sessionData.gate_id, device_id: sessionData.device_id } }]
    });

    const newSession = await session.save();

    // Attach user & lot info for response
    const resp = (newSession.toObject && newSession.toObject()) || newSession;
    resp.user = user;
    resp.lot = lot;

    logger.info('Session created', {
      requestId: req.id,
      session_id: newSession.session_id,
      user_id: newSession.user_id,
      lot_id: newSession.lot_id,
      entry_mode: entryMode,
      status_after: newSession.status,
      lot_ongoing_count: lotAfterIncrement?.ongoing_count
    });

    return res.status(201).json({
      message: 'Session created successfully',
      data: resp
    });
  } catch (error) {
    // Handle race conditions on the unique (user_id, lot_id, status='ongoing') index
    if (error && error.code === 11000) {
      logger.warn('Create session duplicate ongoing session conflict', {
        requestId: req.id,
        method: req.method,
        path: req.originalUrl,
        error: error.message
      });
      return res.status(409).json({
        message: 'User already has an active session in this lot'
      });
    }
    logger.error('Create session error', { requestId: req.id, error: error.message, stack: error.stack });
    next(error);
  }
};

// Get All Sessions
const getAllSessions = async (req, res, next) => {
  try {
    logger.info('Get all sessions', { requestId: req.id, method: req.method, path: req.originalUrl });
    const {
      status,
      user_id,
      lot_id,
      page = 1,
      limit = 10,
      sort_by: rawSortBy = 'createdAt',
      sort_order = 'desc'
    } = req.query;

    const query = {};
    if (status) query.status = status;
    if (user_id) query.user_id = user_id;
    if (lot_id) query.lot_id = lot_id;

    const sort_by = typeof rawSortBy === 'string' && ALLOWED_SORT_FIELDS.includes(rawSortBy)
      ? rawSortBy
      : 'createdAt';
    const sortOrder = sort_order === 'asc' ? 1 : -1;
    const sort = { [sort_by]: sortOrder };

    const pageNum = parsePage(page, 1);
    const { limit: limitNum } = parseLimit(limit, 10);
    const skip = (pageNum - 1) * limitNum;

    const [sessions, total] = await Promise.all([
      Session.find(query).select(LIST_SELECT_EXCLUDE).sort(sort).skip(skip).limit(limitNum),
      Session.countDocuments(query)
    ]);

    const populated = await attachUserAndLotToSessions(sessions);

    return res.status(200).json({
      message: 'Sessions retrieved successfully',
      data: populated,
      pagination: {
        current_page: pageNum,
        total_pages: limitNum > 0 ? Math.ceil(total / limitNum) : 0,
        total_items: total,
        items_per_page: limitNum
      }
    });
  } catch (error) {
    logger.error('Get all sessions error', { requestId: req.id, error: error.message, stack: error.stack });
    next(error);
  }
};

// Get Session By Session ID
const getSessionBySessionId = async (req, res, next) => {
  try {
    logger.info('Get session by id', { requestId: req.id, method: req.method, path: req.originalUrl });
    const { session_id } = req.params;
    if (!session_id) {
      return res.status(400).json({ message: 'Missing session_id parameter' });
    }

    const session = await Session.findOne({ session_id });
    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }

    // attach user & lot
    const [user, lot] = await Promise.all([
      session.user_id ? User.findOne({ user_id: session.user_id }).lean() : null,
      session.lot_id ? Lot.findOne({ lot_id: session.lot_id }).lean() : null
    ]);

    const resp = (session.toObject && session.toObject()) || session;
    resp.user = user || null;
    resp.lot = lot || null;

    return res.status(200).json({
      message: 'Session retrieved successfully',
      data: resp
    });
  } catch (error) {
    logger.error('Get session by session_id error', { requestId: req.id, error: error.message, stack: error.stack });
    next(error);
  }
};

// Update Session
const updateSession = async (req, res, next) => {
  try {
    logger.info('Update session', { requestId: req.id, method: req.method, path: req.originalUrl });
    const { session_id } = req.params;
    const updateData = req.body || {};

    if (!session_id) {
      return res.status(400).json({ message: 'Missing session_id parameter' });
    }

    const existingSession = await Session.findOne({ session_id });
    if (!existingSession) {
      return res.status(404).json({ message: 'Session not found' });
    }

    // Prevent changing complete -> ongoing
    if (existingSession.status === 'complete' && updateData.status === 'ongoing') {
      return res.status(400).json({ message: 'Cannot change completed session back to ongoing' });
    }

    // If updating user_id or lot_id, validate existence using custom id fields
    if (updateData.user_id && updateData.user_id !== existingSession.user_id) {
      const user = await User.findOne({ user_id: updateData.user_id });
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }
      // normalize stored value
      existingSession.user_id = user.user_id;
    }

    if (updateData.lot_id && updateData.lot_id !== existingSession.lot_id) {
      const lot = await Lot.findOne({ lot_id: updateData.lot_id });
      if (!lot) {
        return res.status(404).json({ message: 'Lot not found' });
      }
      existingSession.lot_id = lot.lot_id;
    }

    // Apply other updates (avoid changing session_id)
    Object.keys(updateData).forEach(key => {
      if (key === 'session_id') return;
      if (key === 'user_id' || key === 'lot_id') return; // already handled
      existingSession[key] = updateData[key];
    });

    // Save to trigger pre('save') validations (end_time vs start_time, receipt rules)
    const saved = await existingSession.save();

    // Attach user & lot to response
    const [user, lot] = await Promise.all([
      saved.user_id ? User.findOne({ user_id: saved.user_id }).lean() : null,
      saved.lot_id ? Lot.findOne({ lot_id: saved.lot_id }).lean() : null
    ]);

    const resp = (saved.toObject && saved.toObject()) || saved;
    resp.user = user || null;
    resp.lot = lot || null;

    return res.status(200).json({
      message: 'Session updated successfully',
      data: resp
    });
  } catch (error) {
    logger.error('Update session error', { requestId: req.id, error: error.message, stack: error.stack });
    next(error);
  }
};

// Delete Session
const deleteSession = async (req, res, next) => {
  try {
    logger.info('Delete session', { requestId: req.id, method: req.method, path: req.originalUrl });
    const { session_id } = req.params;
    if (!session_id) {
      return res.status(400).json({ message: 'Missing session_id parameter' });
    }

    const session = await Session.findOne({ session_id });
    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }

    if (session.status === 'ongoing') {
      return res.status(400).json({
        message: 'Cannot delete ongoing session. Please complete the session first.'
      });
    }

    await Session.deleteOne({ session_id });

    return res.status(200).json({
      message: 'Session deleted successfully'
    });
  } catch (error) {
    logger.error('Delete session error', { requestId: req.id, error: error.message, stack: error.stack });
    next(error);
  }
};

module.exports = {
  createSession,
  getAllSessions,
  getSessionBySessionId,
  updateSession,
  deleteSession
};

// Attach plate and entry media immediately after entry trigger
const attachPlate = async (req, res, next) => {
  try {
    logger.info('Attach plate', { requestId: req.id, method: req.method, path: req.originalUrl });
    const { session_id } = req.params;
    const { license_plate, anpr = {}, media = {}, gate_id, device_id } = req.body || {};

    if (!session_id) {
      return res.status(400).json({ message: 'Missing session_id parameter' });
    }

    const session = await Session.findOne({ session_id });
    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }

    if (license_plate) {
      session.license_plate = license_plate;
    }

    // Update ANPR details
    if (anpr && (anpr.plate || anpr.confidence != null || Array.isArray(anpr.candidates))) {
      session.anpr = {
        plate: anpr.plate != null ? String(anpr.plate).toUpperCase() : session.anpr?.plate,
        confidence: anpr.confidence != null ? anpr.confidence : session.anpr?.confidence,
        candidates: Array.isArray(anpr.candidates) ? anpr.candidates : session.anpr?.candidates
      };
    }

    // Update media (entry image)
    if (media && (media.entry_image_url || media.entry_image_hash || media.entry_image_taken_at)) {
      session.media = {
        ...(session.media || {}),
        entry_image_url: media.entry_image_url || session.media?.entry_image_url,
        entry_image_hash: media.entry_image_hash || session.media?.entry_image_hash,
        entry_image_taken_at: media.entry_image_taken_at || session.media?.entry_image_taken_at
      };
    }

    if (gate_id) session.gate_id = gate_id;
    if (device_id) session.device_id = device_id;

    // needs_review if low confidence or no plate
    const confidence = session.anpr?.confidence;
    const plateVal = session.license_plate || session.anpr?.plate;
    const threshold = Number(process.env.ANPR_CONFIDENCE_THRESHOLD || 0.8);
    const needsReview = !plateVal || (typeof confidence === 'number' && confidence < threshold);
    session.review = {
      ...(session.review || {}),
      needs_review: needsReview,
      reviewed: needsReview ? false : session.review?.reviewed || false
    };

    pushSessionEvent(session, 'plate_attached', { plate: session.license_plate || session.anpr?.plate, confidence: session.anpr?.confidence });
    const saved = await session.save();
    return res.status(200).json({
      message: 'Plate/media attached',
      data: saved
    });
  } catch (error) {
    logger.error('Attach plate error', { requestId: req.id, error: error.message, stack: error.stack });
    next(error);
  }
};

// Calculate bill at exit: compute fee, store exit image, return bill for review
const calculateExitBill = async (req, res, next) => {
  try {
    logger.info('Calculate exit bill', { requestId: req.id, method: req.method, path: req.originalUrl });
    const { session_id } = req.params;
    const { amount, rate_per_hour, media = {} } = req.body || {};

    if (!session_id) {
      return res.status(400).json({ message: 'Missing session_id parameter' });
    }

    const session = await Session.findOne({ session_id });
    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }

    if (session.status === 'complete') {
      return res.status(400).json({ message: 'Session already completed' });
    }

    // If a bill has already been calculated and is still unpaid, reuse it instead of recalculating.
    if (session.bill && session.bill.calculated_at && session.bill.status === 'unpaid') {
      const requiresPaymentExisting = Number(session.bill.amount || 0) > 0;
      return res.status(200).json({
        message: 'Bill already calculated',
        data: {
          session_id: session.session_id,
          bill: session.bill,
          requires_payment: requiresPaymentExisting,
          end_time: new Date()
        }
      });
    }

    const endTime = new Date();
    const {
      computedAmount,
      currency,
      requirePayment,
      amountSource,
      ratePerHourUsed
    } = await SessionService.computeGuestBill(session, {
      amount,
      rate_per_hour,
      endTime
    });
    session.bill = { ...(session.bill || {}), currency };

    // Save exit image
    if (media && (media.exit_image_url || media.exit_image_hash || media.exit_image_taken_at)) {
      session.media = {
        ...(session.media || {}),
        exit_image_url: media.exit_image_url || session.media?.exit_image_url,
        exit_image_hash: media.exit_image_hash || session.media?.exit_image_hash,
        exit_image_taken_at: media.exit_image_taken_at || new Date()
      };
    }

    session.bill = {
      ...(session.bill || {}),
      amount: computedAmount,
      status: 'unpaid',
      calculated_at: new Date(),
      amount_source: amountSource,
      rate_per_hour_used: typeof ratePerHourUsed === 'number' ? ratePerHourUsed : undefined
    };
    pushSessionEvent(session, 'bill_calculated', { amount: computedAmount, requires_payment: requirePayment });

    const saved = await session.save();
    return res.status(200).json({
      message: 'Bill calculated',
      data: {
        session_id: saved.session_id,
        bill: saved.bill,
        requires_payment: requirePayment,
        end_time: endTime
      }
    });
  } catch (error) {
    logger.error('Calculate exit bill error', { requestId: req.id, error: error.message, stack: error.stack });
    next(error);
  }
};

// Process payment for a session (idempotent when idempotency_key is provided)
const processPayment = async (req, res, next) => {
  try {
    logger.info('Process payment', { requestId: req.id, method: req.method, path: req.originalUrl });
    const { session_id } = req.params;
    const { method, payment_data = {}, idempotency_key } = req.body || {};

    if (!session_id) {
      return res.status(400).json({ message: 'Missing session_id parameter' });
    }

    const session = await Session.findOne({ session_id });
    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }

    if (session.status === 'complete') {
      return res.status(400).json({ message: 'Session already completed' });
    }

    if (!session.bill || session.bill.status !== 'unpaid') {
      return res.status(400).json({ message: 'No unpaid bill found' });
    }

    // Idempotency: if this key was already used for this session, return success without double charge
    if (idempotency_key) {
      const keys = session.payment_idempotency_keys || [];
      if (keys.includes(idempotency_key)) {
        return res.status(200).json({
          message: 'Payment already processed (idempotent)',
          data: { session_id: session.session_id, bill: session.bill }
        });
      }
    }

    let membershipActive = session.membership_covered_at_entry === true;
    if (!membershipActive) {
      const user = await User.findOne({ user_id: session.user_id }).lean();
      membershipActive = SessionService.isMembershipActive(user);
    }

    // Apply the same optional membership coverage cap as computeGuestBill.
    const capHoursEnv = Number(process.env.MAX_MEMBERSHIP_COVERED_HOURS);
    if (membershipActive && capHoursEnv > 0) {
      const now = new Date();
      const startTime = session.start_time || now;
      const ms = Math.max(0, now - startTime);
      const durationHours = ms / (60 * 60 * 1000);
      if (durationHours > capHoursEnv) {
        membershipActive = false;
      }
    }

    let paymentResult = { covered_by_membership: true };
    if (!membershipActive) {
      if (!method || !['card', 'cash', 'qr', 'nfc', 'visa', 'local_bank'].includes(method)) {
        return res.status(400).json({ message: 'Invalid or missing payment method' });
      }
      paymentResult = {
        success: true,
        transaction_id: `TXN-${Date.now()}`,
        gateway_response: payment_data
      };
      session.bill.receipt = {
        amount: session.bill.amount,
        method,
        transaction_id: paymentResult.transaction_id,
        createdAt: new Date()
      };
    }

    session.bill.status = 'paid';
    if (idempotency_key) {
      if (!session.payment_idempotency_keys) session.payment_idempotency_keys = [];
      session.payment_idempotency_keys.push(idempotency_key);
    }
    pushSessionEvent(session, 'payment_received', { method: method || 'membership' });
    await session.save();

    return res.status(200).json({
      message: 'Payment processed successfully',
      data: {
        session_id: session.session_id,
        bill: session.bill,
        payment_result: paymentResult
      }
    });
  } catch (error) {
    logger.error('Process payment error', { requestId: req.id, error: error.message, stack: error.stack });
    next(error);
  }
};

// Complete session after successful payment
const completeSession = async (req, res, next) => {
  try {
    logger.info('Complete session', { requestId: req.id, method: req.method, path: req.originalUrl });
    const { session_id } = req.params;

    if (!session_id) {
      return res.status(400).json({ message: 'Missing session_id parameter' });
    }

    const session = await Session.findOne({ session_id });
    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }

    if (session.status === 'complete') {
      return res.status(400).json({ message: 'Session already completed' });
    }

    if (!session.bill || session.bill.status !== 'paid') {
      return res.status(400).json({ message: 'Bill must be paid before completing session' });
    }

    session.end_time = new Date();
    session.status = 'complete';
    pushSessionEvent(session, 'completed', { gate_id: session.gate_id });

    const mongoSession = await mongoose.startSession();
    let lotAfter = null;
    try {
      await mongoSession.withTransaction(async () => {
        await session.save({ session: mongoSession });
        lotAfter = await decrementLotOngoingCount(session.lot_id, mongoSession);
      });
    } finally {
      mongoSession.endSession();
    }

    logger.info('Session completed successfully', {
      requestId: req.id,
      session_id: session.session_id,
      user_id: session.user_id,
      lot_id: session.lot_id,
      status_before: 'ongoing',
      status_after: session.status,
      lot_ongoing_count: lotAfter ? lotAfter.ongoing_count : undefined
    });

    return res.status(200).json({
      message: 'Session completed successfully',
      data: session
    });
  } catch (error) {
    logger.error('Complete session error', { requestId: req.id, error: error.message, stack: error.stack });
    next(error);
  }
};

// Guest entry: thin wrapper around createSession with explicit entry_mode = 'guest'
const guestEntry = async (req, res, next) => {
  req.body = req.body || {};
  req.body.entry_mode = 'guest';
  return createSession(req, res, next);
};

// Lookup ongoing session(s) by license plate (e.g. lost card / exit by plate only)
const lookupByPlate = async (req, res, next) => {
  try {
    logger.info('Lookup by plate', { requestId: req.id, method: req.method, path: req.originalUrl });
    const { license_plate } = req.query;
    if (!license_plate || !String(license_plate).trim()) {
      return res.status(400).json({ message: 'license_plate query required' });
    }
    const plate = String(license_plate).trim().toUpperCase();
    const sessions = await Session.find({
      status: 'ongoing',
      $or: [
        { license_plate: plate },
        { 'anpr.plate': plate }
      ]
    })
      .select(LIST_SELECT_EXCLUDE)
      .lean();
    const populated = await attachUserAndLotToSessions(sessions);
    return res.status(200).json({
      message: 'Sessions found',
      data: populated
    });
  } catch (error) {
    logger.error('Lookup by plate error', { requestId: req.id, error: error.message, stack: error.stack });
    next(error);
  }
};

// Staff override: complete session without normal payment (lost card, dispute, etc.)
const exitOverride = async (req, res, next) => {
  try {
    logger.info('Exit override', { requestId: req.id, method: req.method, path: req.originalUrl });
    const { session_id } = req.params;
    const { reason, admin_id, amount_paid } = req.body || {};
    const session = await Session.findOne({ session_id });
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (session.status === 'complete') {
      return res.status(400).json({ message: 'Session already completed' });
    }
    session.end_time = new Date();
    session.status = 'complete';
    if (session.bill) session.bill.status = 'paid';
    pushSessionEvent(session, 'exit_override', { reason, admin_id, amount_paid });

    const mongoSession = await mongoose.startSession();
    let lotAfter = null;
    try {
      await mongoSession.withTransaction(async () => {
        await session.save({ session: mongoSession });
        lotAfter = await decrementLotOngoingCount(session.lot_id, mongoSession);
      });
    } finally {
      mongoSession.endSession();
    }

    logger.info('Session completed via exit override', {
      requestId: req.id,
      session_id: session.session_id,
      user_id: session.user_id,
      lot_id: session.lot_id,
      status_before: 'ongoing',
      status_after: session.status,
      lot_ongoing_count: lotAfter ? lotAfter.ongoing_count : undefined
    });
    return res.status(200).json({
      message: 'Session completed (override)',
      data: session
    });
  } catch (error) {
    logger.error('Exit override error', { requestId: req.id, error: error.message, stack: error.stack });
    next(error);
  }
};

// Atomic exit: calculate bill + process payment + complete in one call
const exitFlow = async (req, res, next) => {
  try {
    logger.info('Exit flow', { requestId: req.id, method: req.method, path: req.originalUrl });
    const { session_id } = req.params;
    const { rate_per_hour, amount, payment_method, idempotency_key, exit_media = {} } = req.body || {};
    const session = await Session.findOne({ session_id });
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (session.status === 'complete') {
      return res.status(400).json({ message: 'Session already completed' });
    }

    const endTime = new Date();

    let computedAmount;
    let currency;
    let requirePayment;
    let amountSource;
    let ratePerHourUsed;

    // Reuse existing calculated bill when present to avoid drift and re-resolution.
    if (session.bill && session.bill.calculated_at) {
      computedAmount = Number(session.bill.amount || 0);
      currency = session.bill.currency || 'VND';
      requirePayment = computedAmount > 0 && session.bill.status !== 'paid';
    } else {
      const result = await SessionService.computeGuestBill(session, {
        amount,
        rate_per_hour,
        endTime
      });
      computedAmount = result.computedAmount;
      currency = result.currency;
      requirePayment = result.requirePayment;
      amountSource = result.amountSource;
      ratePerHourUsed = result.ratePerHourUsed;
      session.bill = session.bill || {};
      session.bill.currency = currency;
      session.bill.amount = computedAmount;
      session.bill.status = requirePayment ? 'unpaid' : 'paid';
      session.bill.calculated_at = new Date();
      if (amountSource) {
        session.bill.amount_source = amountSource;
      }
      if (typeof ratePerHourUsed === 'number') {
        session.bill.rate_per_hour_used = ratePerHourUsed;
      }
      pushSessionEvent(session, 'bill_calculated', { amount: computedAmount, requires_payment: requirePayment });
    }

    const membershipActive = !requirePayment;

    if (exit_media && (exit_media.exit_image_url || exit_media.exit_image_hash)) {
      session.media = session.media || {};
      session.media.exit_image_url = exit_media.exit_image_url || session.media.exit_image_url;
      session.media.exit_image_hash = exit_media.exit_image_hash || session.media.exit_image_hash;
      session.media.exit_image_taken_at = exit_media.exit_image_taken_at || new Date();
    }

    if (!membershipActive && computedAmount > 0 && (!session.bill || session.bill.status !== 'paid')) {
      const method = payment_method || 'cash';
      if (idempotency_key && (session.payment_idempotency_keys || []).includes(idempotency_key)) {
        // already paid in a previous call
      } else {
        session.bill.receipt = {
          amount: computedAmount,
          method,
          transaction_id: `TXN-${Date.now()}`,
          createdAt: new Date()
        };
        session.bill.status = 'paid';
        if (idempotency_key) {
          session.payment_idempotency_keys = session.payment_idempotency_keys || [];
          session.payment_idempotency_keys.push(idempotency_key);
        }
        pushSessionEvent(session, 'payment_received', { method });
      }
    } else if (membershipActive) {
      session.bill.status = 'paid';
      pushSessionEvent(session, 'payment_received', { method: 'membership' });
    }

    session.end_time = endTime;
    session.status = 'complete';
    pushSessionEvent(session, 'completed', { gate_id: session.gate_id });

    const mongoSession = await mongoose.startSession();
    let lotAfter = null;
    try {
      await mongoSession.withTransaction(async () => {
        await session.save({ session: mongoSession });
        lotAfter = await decrementLotOngoingCount(session.lot_id, mongoSession);
      });
    } finally {
      mongoSession.endSession();
    }

    logger.info('Exit flow completed', {
      requestId: req.id,
      session_id: session.session_id,
      user_id: session.user_id,
      lot_id: session.lot_id,
      status_before: 'ongoing',
      status_after: session.status,
      lot_ongoing_count: lotAfter ? lotAfter.ongoing_count : undefined
    });

    return res.status(200).json({
      message: 'Exit completed',
      data: session
    });
  } catch (error) {
    logger.error('Exit flow error', { requestId: req.id, error: error.message, stack: error.stack });
    next(error);
  }
};

// Pre-calculated estimated bill (running total before exit)
const estimateBill = async (req, res, next) => {
  try {
    logger.info('Estimate bill', { requestId: req.id, method: req.method, path: req.originalUrl });
    const { session_id } = req.params;
    const { rate_per_hour } = req.query;
    const session = await Session.findOne({ session_id }).lean();
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (session.status === 'complete') {
      return res.status(400).json({ message: 'Session already completed' });
    }
    const honourAtEntry = session.membership_covered_at_entry === true;
    if (honourAtEntry) {
      return res.status(200).json({
        message: 'Estimated bill',
        data: { amount: 0, currency: 'VND', covered_by_membership: true, duration_minutes: Math.floor((Date.now() - new Date(session.start_time).getTime()) / 60000) }
      });
    }
    const now = new Date();
    const ms = Math.max(0, now - new Date(session.start_time));
    let rate = Number(rate_per_hour ?? process.env.RATE_PER_HOUR);
    let currency = (session.bill && session.bill.currency) || 'VND';
    if (!(rate > 0)) {
      const resolved = await SessionService.resolveGuestRate(currency);
      rate = resolved.rate;
      currency = resolved.currency;
    }
    const hours = Math.ceil(ms / (60 * 60 * 1000));
    const amount = hours * (rate > 0 ? rate : 0);
    return res.status(200).json({
      message: 'Estimated bill',
      data: {
        amount,
        currency,
        duration_minutes: Math.floor(ms / 60000),
        rate_per_hour: rate
      }
    });
  } catch (error) {
    logger.error('Estimate bill error', { requestId: req.id, error: error.message, stack: error.stack });
    next(error);
  }
};

// Manual plate correction (e.g. ANPR mismatch)
const updatePlate = async (req, res, next) => {
  try {
    logger.info('Update plate', { requestId: req.id, method: req.method, path: req.originalUrl });
    const { session_id } = req.params;
    const { license_plate, reason } = req.body || {};
    const session = await Session.findOne({ session_id });
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (license_plate) session.license_plate = String(license_plate).trim().toUpperCase();
    if (session.anpr) session.anpr.plate = session.license_plate || session.anpr.plate;
    if (reason) {
      session.review = session.review || {};
      session.review.notes = (session.review.notes || '') + (reason ? ` [Plate update: ${reason}]` : '');
    }
    pushSessionEvent(session, 'plate_updated', { license_plate: session.license_plate, reason });
    const saved = await session.save();
    return res.status(200).json({ message: 'Plate updated', data: saved });
  } catch (error) {
    logger.error('Update plate error', { requestId: req.id, error: error.message, stack: error.stack });
    next(error);
  }
};

// Stale unpaid: list sessions with bill calculated but unpaid for longer than threshold (e.g. 30 min)
const getStaleUnpaid = async (req, res, next) => {
  try {
    logger.info('Get stale unpaid', { requestId: req.id, method: req.method, path: req.originalUrl });
    const thresholdMinutes = Number(req.query.threshold_minutes) || 30;
    const since = new Date(Date.now() - thresholdMinutes * 60 * 1000);
    const sessions = await Session.find({
      status: 'ongoing',
      'bill.status': 'unpaid',
      'bill.calculated_at': { $lte: since }
    })
      .select(LIST_SELECT_EXCLUDE)
      .lean();
    const populated = await attachUserAndLotToSessions(sessions);
    return res.status(200).json({
      message: 'Stale unpaid sessions',
      data: populated,
      threshold_minutes: thresholdMinutes
    });
  } catch (error) {
    logger.error('Stale unpaid error', { requestId: req.id, error: error.message, stack: error.stack });
    next(error);
  }
};

module.exports.attachPlate = attachPlate;
module.exports.calculateExitBill = calculateExitBill;
module.exports.processPayment = processPayment;
module.exports.completeSession = completeSession;
module.exports.guestEntry = guestEntry;
module.exports.lookupByPlate = lookupByPlate;
module.exports.exitOverride = exitOverride;
module.exports.exitFlow = exitFlow;
module.exports.estimateBill = estimateBill;
module.exports.updatePlate = updatePlate;
module.exports.getStaleUnpaid = getStaleUnpaid;
