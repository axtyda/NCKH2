// controllers/SessionController.js
const mongoose = require('mongoose');
const Session = require('../models/Session');
const User = require('../models/User');
const Lot = require('../models/Lot');
const Device = require('../models/Device');
const GuestCard = require('../models/GuestCard');
const { parseLimit, parsePage } = require('../lib/pagination');
const logger = require('../lib/logger');
const auditLog = require('../lib/auditLog');
const SessionService = require('../services/SessionService');
const PaymentService = require('../services/PaymentService');
const { isValidMethod, isGatewayMethod, isCashMethod } = require('../services/payments/paymentServiceInterface');
const Transaction = require('../models/Transaction');

/** Allowed sort fields for getAllSessions (user-controlled sort_by is validated against this). */
const ALLOWED_SORT_FIELDS = ['createdAt', 'updatedAt', 'start_time', 'end_time', 'session_id', 'status'];

/** Fields to exclude from list queries to reduce payload (events and media can be large). */
const LIST_SELECT_EXCLUDE = '-events -media';

/** Exclude sensitive user fields when attaching user to session responses (e.g. list, lookup-by-plate, lookup-by-rfid). */
const USER_SAFE_SELECT = '-password';

/** session_id format: SES + alphanumeric (e.g. SESa1b2c3d4). Max length to prevent abuse. */
const SESSION_ID_REGEX = /^SES[a-zA-Z0-9]+$/;
const SESSION_ID_MAX_LEN = 32;

/** Only these fields may be set via PUT /:session_id (prevents mass-assignment of status, bill, end_time, etc.). */
const ALLOWED_UPDATE_FIELDS = ['license_plate', 'gate_id', 'device_id', 'review', 'anpr', 'media'];

const { getGateFromLot } = require('../lib/lotHelpers');
const mqttService = require('../services/mqttService');
const configService = require('../services/configService');

/**
 * Validate session_id param: format and length. Returns error message or null if valid.
 */
function validateSessionId(session_id) {
  if (!session_id || typeof session_id !== 'string') return 'Missing or invalid session_id';
  const trimmed = session_id.trim();
  if (trimmed.length > SESSION_ID_MAX_LEN) return 'session_id too long';
  if (!SESSION_ID_REGEX.test(trimmed)) return 'session_id must match format SES + alphanumeric';
  return null;
}

/**
 * Map a Session document (with attached user/lot) to the mobile history summary DTO.
 * This is the shape consumed by the mobile app for the history list.
 */
function mapSessionToMobileSummary(session) {
  const obj = session.toObject ? session.toObject() : { ...session };
  const bill = obj.bill || {};
  const totalAmount = Number(bill.amount || 0);
  const membershipCovered =
    totalAmount === 0 &&
    (obj.membership_covered_at_entry === true ||
      (bill.receipt && bill.receipt.method === 'membership'));

  return {
    id: obj.session_id,
    lotId: obj.lot_id,
    lotName: obj.lot && obj.lot.lotName ? obj.lot.lotName : undefined,
    vehiclePlate: obj.license_plate || (obj.anpr && obj.anpr.plate) || undefined,
    startTime: obj.start_time,
    endTime: obj.end_time || null,
    status: obj.status,
    billStatus: bill.status || 'unpaid',
    totalAmount,
    currency: bill.currency || 'VND',
    membershipCovered
  };
}

/**
 * Map a Session document (with attached user/lot) to the mobile receipt/detail DTO.
 * This is the shape consumed by the mobile app for the session detail screen.
 */
function mapSessionToMobileDetail(session) {
  const obj = session.toObject ? session.toObject() : { ...session };
  const bill = obj.bill || {};
  const totalAmount = Number(bill.amount || 0);

  const membershipCovered =
    totalAmount === 0 &&
    (obj.membership_covered_at_entry === true ||
      (bill.receipt && bill.receipt.method === 'membership'));

  const start = obj.start_time ? new Date(obj.start_time) : null;
  const end = obj.end_time ? new Date(obj.end_time) : new Date();
  const durationMinutes =
    start && end ? Math.max(0, Math.floor((end.getTime() - start.getTime()) / 60000)) : 0;

  const listPrice =
    typeof bill.list_price === 'number'
      ? bill.list_price
      : typeof bill.original_amount === 'number'
      ? bill.original_amount
      : totalAmount;

  const discountAmount =
    listPrice > totalAmount ? listPrice - totalAmount : membershipCovered ? totalAmount : 0;

  const receipt = bill.receipt || {};

  return {
    id: obj.session_id,
    lotId: obj.lot_id,
    lotName: obj.lot && obj.lot.lotName ? obj.lot.lotName : undefined,
    vehiclePlate: obj.license_plate || (obj.anpr && obj.anpr.plate) || undefined,
    startTime: obj.start_time,
    endTime: obj.end_time || null,
    status: obj.status,
    billStatus: bill.status || 'unpaid',
    totalAmount,
    currency: bill.currency || 'VND',
    membershipCovered,
    durationMinutes,
    rateLabel: bill.amount_source || 'membership/guest',
    receipt: {
      amount: totalAmount,
      listPrice,
      discountAmount,
      method: receipt.method || (membershipCovered ? 'membership' : undefined),
      transactionId: receipt.transaction_id,
      createdAt: receipt.createdAt || bill.calculated_at || obj.end_time || obj.updated_at
    }
  };
}

/**
 * Resource-level authorization: admin and kiosk may act on any session; other roles only on their own (session.user_id === req.user.id).
 * Returns true if allowed, false otherwise (caller should respond 403).
 */
function canAccessSession(req, session) {
  const role = req.user && req.user.role;
  if (role === 'admin' || role === 'kiosk') return true;
  const sessionUserId = session && (session.user_id || (session.toObject && session.toObject().user_id));
  return !!req.user && req.user.id != null && String(sessionUserId) === String(req.user.id);
}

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

/** Run callback with a Mongo session/transaction when supported; fallback to no transaction on standalone (e.g. local dev). */
async function runWithOptionalTransaction(callback) {
  const mongoSession = await mongoose.startSession();
  try {
    await mongoSession.withTransaction(async () => {
      await callback(mongoSession);
    });
  } catch (err) {
    const isTransactionNotSupported =
      err.name === 'MongoServerError' &&
      (err.code === 20 || /Transaction numbers are only allowed on a replica set/.test(err.message || ''));
    if (isTransactionNotSupported) {
      await callback(null);
    } else {
      throw err;
    }
  } finally {
    mongoSession.endSession();
  }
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
    userIds.length ? User.find({ user_id: { $in: userIds } }).select(USER_SAFE_SELECT).lean() : [],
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
    if (!sessionData.gate_id || !String(sessionData.gate_id).trim()) {
      return res.status(400).json({ message: 'Missing gate_id' });
    }

    // Validate lot existence by lot_id (custom string field)
    const lot = await Lot.findOne({ lot_id: sessionData.lot_id });
    if (!lot) {
      return res.status(404).json({ message: 'Lot not found' });
    }

    // Validate gate exists in lot (in any zone)
    const gateId = String(sessionData.gate_id).trim();
    const lotLean = lot.toObject ? lot.toObject() : lot;
    const gate = getGateFromLot(lotLean, gateId);
    if (!gate) {
      return res.status(400).json({
        message: 'Gate not found in this lot',
        gate_id: gateId
      });
    }
    sessionData.gate_id = gateId;

    // If this gate has an automatic gate controller, MQTT must be available or we fail
    // (prevents "I scanned but the gate won't open" when the lot uses automatic gates)
    const gateIdsToMatch = [gateId, gate.gateName].filter(Boolean);
    if (gate.gateID) gateIdsToMatch.push(gate.gateID.toString());
    const hasGateController = await Device.exists({
      'target.kind': 'gate',
      'target.gate_id': { $in: gateIdsToMatch },
      role: 'gate_controller'
    });
    if (hasGateController && !mqttService.isAvailable()) {
      return res.status(503).json({
        message: 'Gate control unavailable. Please try again or contact staff.',
        code: 'GATE_CONTROL_UNAVAILABLE'
      });
    }

    let user;
    let membershipActiveAtEntry = false;

    if (entryMode === 'guest') {
      if (sessionData.user_id) {
        user = await User.findOne({ user_id: sessionData.user_id });
        if (!user) {
          return res.status(404).json({ message: 'User not found' });
        }
      } else {
        // Resolve guest user from RFID only: must be a guest card (booth has one reader)
        const gc = await GuestCard.findOne({ card_id: sessionData.RFID, status: 'active' });
        if (!gc) {
          return res.status(400).json({
            message: 'RFID must be a guest card for guest entry. Use POST /api/sessions/entry for automatic guest/member detection.'
          });
        }
        const guestUserId = configService.get('default_guest_user_id');
        if (!guestUserId) {
          return res.status(500).json({ message: 'DEFAULT_GUEST_USER_ID is not configured' });
        }
        user = await User.findOne({ user_id: guestUserId });
        if (!user) {
          return res.status(500).json({ message: 'Configured DEFAULT_GUEST_USER_ID user not found' });
        }
      }
      membershipActiveAtEntry = false;
    } else {
      user = await SessionService.resolveUserFromRfid(sessionData.RFID, {
        user_id: sessionData.user_id
      });
      membershipActiveAtEntry = SessionService.isMembershipActive(user);
    }

    // Concurrent entry prevention:
    // - Guest flow: enforce at most one ongoing session per (RFID, lot)
    // - Member/auto flows: enforce at most one ongoing session per (user_id, lot)
    let existingSession;
    if (entryMode === 'guest') {
      existingSession = await Session.findOne({
        RFID: sessionData.RFID,
        lot_id: lot.lot_id,
        status: 'ongoing'
      });
      if (existingSession) {
        return res.status(409).json({
          message: 'Card already has an active session in this lot',
          data: { existing_session_id: existingSession.session_id }
        });
      }
    } else {
      existingSession = await Session.findOne({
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

    // Open gate via MQTT (physical controller subscribes to parking/gates/{gate_id}/control)
    const durationMs = configService.get('gate_open_duration_ms');
    const published = mqttService.publish(
      `gates/${gateId}/control`,
      { command: 'open_gate', params: { duration_ms: durationMs } }
    );
    if (!published) {
      logger.warn('Gate open command not sent (MQTT disabled or disconnected)', {
        requestId: req.id,
        gate_id: gateId,
        session_id: newSession.session_id
      });
    }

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
    // Handle race conditions on the unique (user_id, lot_id, RFID, status='ongoing') index
    if (error && error.code === 11000) {
      logger.warn('Create session duplicate ongoing session conflict', {
        requestId: req.id,
        method: req.method,
        path: req.originalUrl,
        error: error.message
      });
      return res.status(409).json({
        message: 'Active session already exists in this lot'
      });
    }
    logger.error('Create session error', { requestId: req.id, error: error.message, stack: error.stack });
    next(error);
  }
};

// Get All Sessions
const getAllSessions = async (req, res, next) => {
  try {
    const startedAt = Date.now();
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
    // Resource-level: non-admin/non-kiosk see only their own sessions
    if (req.user && req.user.role !== 'admin' && req.user.role !== 'kiosk') {
      query.user_id = req.user.id;
    }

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
    const mobileSummaries = populated.map(mapSessionToMobileSummary);

    logger.info('Get all sessions success', {
      requestId: req.id,
      total_items: total,
      returned_items: mobileSummaries.length,
      page: pageNum,
      limit: limitNum,
      duration_ms: Date.now() - startedAt
    });

    return res.status(200).json({
      message: 'Sessions retrieved successfully',
      data: mobileSummaries,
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
    const startedAt = Date.now();
    logger.info('Get session by id', { requestId: req.id, method: req.method, path: req.originalUrl });
    const { session_id } = req.params;
    const sidErr = validateSessionId(session_id);
    if (sidErr) return res.status(400).json({ message: sidErr });

    const session = await Session.findOne({ session_id }).select('-events');
    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }
    if (!canAccessSession(req, session)) {
      return res.status(403).json({ message: 'Not authorized to access this session' });
    }

    // attach user & lot
    const [user, lot] = await Promise.all([
      session.user_id ? User.findOne({ user_id: session.user_id }).lean() : null,
      session.lot_id ? Lot.findOne({ lot_id: session.lot_id }).lean() : null
    ]);

    const resp = (session.toObject && session.toObject()) || session;
    resp.user = user || null;
    resp.lot = lot || null;

    const mobileDetail = mapSessionToMobileDetail(resp);

    logger.info('Get session by id success', {
      requestId: req.id,
      session_id: session.session_id,
      user_id: session.user_id,
      lot_id: session.lot_id,
      duration_ms: Date.now() - startedAt
    });

    return res.status(200).json({
      message: 'Session retrieved successfully',
      data: mobileDetail
    });
  } catch (error) {
    logger.error('Get session by session_id error', { requestId: req.id, error: error.message, stack: error.stack });
    next(error);
  }
};

// Update Session (allowlisted fields only; prevents mass-assignment of status, bill, end_time)
const updateSession = async (req, res, next) => {
  try {
    logger.info('Update session', { requestId: req.id, method: req.method, path: req.originalUrl });
    const { session_id } = req.params;
    const updateData = req.body || {};

    const sidErr = validateSessionId(session_id);
    if (sidErr) return res.status(400).json({ message: sidErr });

    const existingSession = await Session.findOne({ session_id });
    if (!existingSession) {
      return res.status(404).json({ message: 'Session not found' });
    }
    if (!canAccessSession(req, existingSession)) {
      return res.status(403).json({ message: 'Not authorized to access this session' });
    }

    // Only admin/kiosk may change user_id or lot_id; validate existence when allowed
    const isPrivileged = req.user && (req.user.role === 'admin' || req.user.role === 'kiosk');
    if (isPrivileged && updateData.user_id && updateData.user_id !== existingSession.user_id) {
      const user = await User.findOne({ user_id: updateData.user_id });
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }
      existingSession.user_id = user.user_id;
    }
    if (isPrivileged && updateData.lot_id && updateData.lot_id !== existingSession.lot_id) {
      const lot = await Lot.findOne({ lot_id: updateData.lot_id });
      if (!lot) {
        return res.status(404).json({ message: 'Lot not found' });
      }
      existingSession.lot_id = lot.lot_id;
    }

    // Apply only allowlisted fields (no status, bill, end_time, events, etc.)
    Object.keys(updateData).forEach(key => {
      if (key === 'session_id') return;
      if (key === 'user_id' || key === 'lot_id') return; // already handled above when privileged
      if (ALLOWED_UPDATE_FIELDS.includes(key)) {
        existingSession[key] = updateData[key];
      }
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
    const sidErr = validateSessionId(session_id);
    if (sidErr) return res.status(400).json({ message: sidErr });

    const session = await Session.findOne({ session_id });
    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }
    if (!canAccessSession(req, session)) {
      return res.status(403).json({ message: 'Not authorized to access this session' });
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

    const sidErr = validateSessionId(session_id);
    if (sidErr) return res.status(400).json({ message: sidErr });

    const session = await Session.findOne({ session_id });
    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }
    if (!canAccessSession(req, session)) {
      return res.status(403).json({ message: 'Not authorized to access this session' });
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
    const threshold = configService.get('anpr_confidence_threshold');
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

    const sidErr = validateSessionId(session_id);
    if (sidErr) return res.status(400).json({ message: sidErr });

    const session = await Session.findOne({ session_id });
    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }
    if (!canAccessSession(req, session)) {
      return res.status(403).json({ message: 'Not authorized to access this session' });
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
// Gateway (card/QR): returns payment_url only; session marked paid via webhook. Cash: requires cash_drawer_confirmed, then marks paid.
const processPayment = async (req, res, next) => {
  try {
    logger.info('Process payment', { requestId: req.id, method: req.method, path: req.originalUrl });
    const { session_id } = req.params;
    const { method, payment_data = {}, idempotency_key } = req.body || {};

    const sidErr = validateSessionId(session_id);
    if (sidErr) return res.status(400).json({ message: sidErr });

    const session = await Session.findOne({ session_id });
    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }
    if (!canAccessSession(req, session)) {
      return res.status(403).json({ message: 'Not authorized to access this session' });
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
    const capHoursEnv = configService.get('max_membership_covered_hours');
    if (membershipActive && capHoursEnv > 0) {
      const now = new Date();
      const startTime = session.start_time || now;
      const ms = Math.max(0, now - startTime);
      const durationHours = ms / (60 * 60 * 1000);
      if (durationHours > capHoursEnv) {
        membershipActive = false;
      }
    }

    if (membershipActive) {
      session.bill.status = 'paid';
      pushSessionEvent(session, 'payment_received', { method: 'membership' });
      await session.save();
      return res.status(200).json({
        message: 'Payment processed successfully',
        data: {
          session_id: session.session_id,
          bill: session.bill,
          payment_result: { covered_by_membership: true }
        }
      });
    }

    if (!method || !isValidMethod(method)) {
      return res.status(400).json({ message: 'Invalid or missing payment method' });
    }

    // Gateway (card/QR): initiate only; return payment_url; session not marked paid until webhook
    if (isGatewayMethod(method)) {
      try {
        const result = await PaymentService.initiate(session, method, payment_data);
        return res.status(200).json({
          message: 'Payment initiated; complete payment at gateway then session will be updated via webhook',
          data: {
            payment_url: result.payment_url,
            session_id: result.session_id,
            provider: result.provider
          }
        });
      } catch (err) {
        logger.warn('Payment initiate failed', { requestId: req.id, error: err.message });
        const status = err.message && err.message.includes('config') ? 503 : 502;
        return res.status(status).json({ message: err.message || 'Payment gateway unavailable' });
      }
    }

    // Cash: require cash drawer confirmation; then mark session paid
    if (isCashMethod(method)) {
      if (payment_data.amount != null) {
        const billAmount = PaymentService.getBillAmount(session);
        const payAmount = Number(payment_data.amount);
        if (!Number.isNaN(payAmount) && Math.round(payAmount) !== Math.round(billAmount)) {
          return res.status(400).json({ message: 'Payment amount does not match session bill amount' });
        }
      }
      try {
        const result = PaymentService.confirmCash(session, method, payment_data);
        session.bill.receipt = {
          amount: session.bill.amount,
          method,
          transaction_id: result.transaction_id,
          createdAt: new Date(),
          provider: 'cash',
          confirmed_via: 'cash_drawer',
          ...(result.confirmed_by && { confirmed_by: result.confirmed_by })
        };
        session.bill.status = 'paid';
        if (idempotency_key) {
          if (!session.payment_idempotency_keys) session.payment_idempotency_keys = [];
          session.payment_idempotency_keys.push(idempotency_key);
        }
        pushSessionEvent(session, 'payment_received', { method: 'cash' });
        await session.save();

        // Record transaction for cash payment
        try {
          await Transaction.create({
            type: "parking",
            amount: session.bill.amount,
            currency: session.bill.currency || "VND",
            user_id: session.user_id,
            reference_id: session.session_id,
            lot_id: session.lot_id,
            description: `Thanh toán gửi xe (Tiền mặt) - Session ${session.session_id}`,
            status: "completed",
            metadata: { method: 'cash', transaction_id: result.transaction_id }
          });
        } catch (txnErr) {
          logger.error('Failed to create parking transaction (cash)', { session_id: session.session_id, error: txnErr.message });
        }

        return res.status(200).json({
          message: 'Payment processed successfully',
          data: {
            session_id: session.session_id,
            bill: session.bill,
            payment_result: { success: true, transaction_id: result.transaction_id }
          }
        });
      } catch (err) {
        return res.status(400).json({ message: err.message || 'Cash payment requires cash drawer confirmation' });
      }
    }

    return res.status(400).json({ message: 'Invalid or missing payment method' });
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

    const sidErr = validateSessionId(session_id);
    if (sidErr) return res.status(400).json({ message: sidErr });

    const session = await Session.findOne({ session_id });
    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }
    if (!canAccessSession(req, session)) {
      return res.status(403).json({ message: 'Not authorized to access this session' });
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

    let lotAfter = null;
    await runWithOptionalTransaction(async (mongoSession) => {
      await session.save(mongoSession ? { session: mongoSession } : {});
      lotAfter = await decrementLotOngoingCount(session.lot_id, mongoSession);
    });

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
// user_id is optional: when omitted, guest user is resolved from RFID (must be a guest card).
const guestEntry = async (req, res, next) => {
  req.body = req.body || {};
  req.body.entry_mode = 'guest';
  return createSession(req, res, next);
};

// Unified entry: one endpoint for the booth. Body: { RFID, lot_id } (optional gate_id, device_id).
// Resolves user from RFID (guest card -> guest session, member card -> member session). No user_id or entry_mode needed.
const unifiedEntry = async (req, res, next) => {
  try {
    const body = req.body || {};
    if (!body.RFID) {
      return res.status(400).json({ message: 'Missing RFID' });
    }
    if (!body.lot_id) {
      return res.status(400).json({ message: 'Missing lot_id' });
    }
    const user = await SessionService.resolveUserFromRfid(body.RFID, {});
    const entryMode = user.user_id === configService.get('default_guest_user_id') ? 'guest' : 'member';
    req.body = {
      ...body,
      user_id: user.user_id,
      entry_mode: entryMode
    };
    return createSession(req, res, next);
  } catch (err) {
    next(err);
  }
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

// Lookup ongoing session(s) by RFID (verification at exit, without changing state).
// Unknown RFID returns same shape as "valid RFID but no session" to avoid enumeration (200 + empty data).
const lookupByRfid = async (req, res, next) => {
  try {
    logger.info('Lookup by RFID', { requestId: req.id, method: req.method, path: req.originalUrl });
    const { rfid, lot_id } = req.query || {};

    if (!rfid || !String(rfid).trim()) {
      return res.status(400).json({ message: 'rfid query required' });
    }

    const cardValue = String(rfid).trim();
    let user;
    try {
      user = await SessionService.resolveUserFromRfid(cardValue);
    } catch (err) {
      // Do not leak whether RFID is valid: only for "unknown card" return same shape as "no session"
      if (err && err.name === 'ApiError' && err.message === 'Unknown RFID card') {
        return res.status(200).json({
          message: 'No ongoing session for this RFID',
          data: []
        });
      }
      throw err;
    }

    const query = {
      status: 'ongoing',
      user_id: user.user_id
    };
    if (lot_id) {
      query.lot_id = lot_id;
    }

    const sessions = await Session.find(query)
      .select(LIST_SELECT_EXCLUDE)
      .lean();

    const populated = await attachUserAndLotToSessions(sessions);
    const hasSessions = Array.isArray(populated) && populated.length > 0;

    return res.status(200).json({
      message: hasSessions ? 'Ongoing sessions found for RFID' : 'No ongoing session for this RFID',
      data: populated
    });
  } catch (error) {
    logger.error('Lookup by RFID error', { requestId: req.id, error: error.message, stack: error.stack });
    next(error);
  }
};

// Staff override: complete session without normal payment (lost card, dispute, etc.)
const exitOverride = async (req, res, next) => {
  try {
    logger.info('Exit override', { requestId: req.id, method: req.method, path: req.originalUrl });
    const { session_id } = req.params;
    const { reason, admin_id, amount_paid } = req.body || {};

    const sidErr = validateSessionId(session_id);
    if (sidErr) return res.status(400).json({ message: sidErr });

    const session = await Session.findOne({ session_id });
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (!canAccessSession(req, session)) {
      return res.status(403).json({ message: 'Not authorized to access this session' });
    }
    if (session.status === 'complete') {
      return res.status(400).json({ message: 'Session already completed' });
    }
    const oldMinimal = { session_id: session.session_id, status: session.status };
    session.end_time = new Date();
    session.status = 'complete';
    if (session.bill) session.bill.status = 'paid';
    pushSessionEvent(session, 'exit_override', { reason, admin_id, amount_paid });

    let lotAfter = null;
    await runWithOptionalTransaction(async (mongoSession) => {
      await session.save(mongoSession ? { session: mongoSession } : {});
      lotAfter = await decrementLotOngoingCount(session.lot_id, mongoSession);
    });

    const newMinimal = { session_id: session.session_id, status: session.status };
    await auditLog.record(req, 'update', 'session', oldMinimal, newMinimal);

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
    const {
      rate_per_hour,
      amount,
      payment_method,
      payment_data = {},
      idempotency_key,
      exit_media = {}
    } = req.body || {};

    const sidErr = validateSessionId(session_id);
    if (sidErr) return res.status(400).json({ message: sidErr });

    const session = await Session.findOne({ session_id });
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (!canAccessSession(req, session)) {
      return res.status(403).json({ message: 'Not authorized to access this session' });
    }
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

    const billAlreadyPaid = !!(session.bill && session.bill.status === 'paid');

    if (!membershipActive && computedAmount > 0 && !billAlreadyPaid) {
      if (!payment_method) {
        return res.status(400).json({ message: 'payment_method required when bill is unpaid' });
      }

      if (isGatewayMethod(payment_method)) {
        return res.status(400).json({
          message: 'Bill is unpaid; complete gateway payment first then retry exit'
        });
      }

      if (!isCashMethod(payment_method)) {
        return res.status(400).json({
          message: 'Unsupported payment_method for exit; use cash or complete payment first'
        });
      }

      if (idempotency_key && (session.payment_idempotency_keys || []).includes(idempotency_key)) {
        // already confirmed in a previous atomic exit call – nothing to do
      } else {
        // Optional safety: if client sends an amount, ensure it matches the bill
        if (payment_data.amount != null) {
          const billAmount = PaymentService.getBillAmount(session);
          const payAmount = Number(payment_data.amount);
          if (!Number.isNaN(payAmount) && Math.round(payAmount) !== Math.round(billAmount)) {
            return res
              .status(400)
              .json({ message: 'Payment amount does not match session bill amount' });
          }
        }

        try {
          const result = PaymentService.confirmCash(session, payment_method, payment_data);
          session.bill.receipt = {
            amount: computedAmount,
            method: payment_method,
            transaction_id: result.transaction_id,
            createdAt: new Date(),
            provider: 'cash',
            confirmed_via: 'cash_drawer',
            ...(result.confirmed_by && { confirmed_by: result.confirmed_by })
          };
          session.bill.status = 'paid';
          if (idempotency_key) {
            session.payment_idempotency_keys = session.payment_idempotency_keys || [];
            session.payment_idempotency_keys.push(idempotency_key);
          }
          pushSessionEvent(session, 'payment_received', { method: 'cash' });

          // Record transaction for cash payment in exit flow
          try {
            await Transaction.create({
              type: "parking",
              amount: computedAmount,
              currency: currency || "VND",
              user_id: session.user_id,
              reference_id: session.session_id,
              lot_id: session.lot_id,
              description: `Thanh toán gửi xe (Exit Flow - Tiền mặt) - Session ${session.session_id}`,
              status: "completed",
              metadata: { method: 'cash', transaction_id: result.transaction_id }
            });
          } catch (txnErr) {
            logger.error('Failed to create parking transaction (exit flow cash)', { session_id: session.session_id, error: txnErr.message });
          }
        } catch (err) {
          return res.status(400).json({
            message: err.message || 'Cash payment requires cash_drawer_confirmed'
          });
        }
      }
    } else if (membershipActive && !billAlreadyPaid) {
      session.bill.status = 'paid';
      pushSessionEvent(session, 'payment_received', { method: 'membership' });
      
      // We could record a 0-amount transaction for membership if needed
      // but usually we care about cash/gateway for "Revenue".
    }

    session.end_time = endTime;
    session.status = 'complete';
    pushSessionEvent(session, 'completed', { gate_id: session.gate_id });

    let lotAfter = null;
    await runWithOptionalTransaction(async (mongoSession) => {
      await session.save(mongoSession ? { session: mongoSession } : {});
      lotAfter = await decrementLotOngoingCount(session.lot_id, mongoSession);
    });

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

    const sidErr = validateSessionId(session_id);
    if (sidErr) return res.status(400).json({ message: sidErr });

    const session = await Session.findOne({ session_id }).lean();
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (!canAccessSession(req, session)) {
      return res.status(403).json({ message: 'Not authorized to access this session' });
    }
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
    let rate = Number(rate_per_hour ?? configService.get('rate_per_hour'));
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

    const sidErr = validateSessionId(session_id);
    if (sidErr) return res.status(400).json({ message: sidErr });

    const session = await Session.findOne({ session_id });
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (!canAccessSession(req, session)) {
      return res.status(403).json({ message: 'Not authorized to access this session' });
    }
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
module.exports.unifiedEntry = unifiedEntry;
module.exports.lookupByPlate = lookupByPlate;
module.exports.lookupByRfid = lookupByRfid;
module.exports.exitOverride = exitOverride;
module.exports.exitFlow = exitFlow;
module.exports.estimateBill = estimateBill;
module.exports.updatePlate = updatePlate;
module.exports.getStaleUnpaid = getStaleUnpaid;
