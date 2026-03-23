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

// IMPROVEMENT from Snippet 2: Operator role check
function isOperatorRole(req) {
  const role = req.user && req.user.role;
  return role === 'admin' || role === 'kiosk';
}

// IMPROVEMENT from Snippet 2: Media normalization
function normalizeSessionMedia(media = {}) {
  if (!media || typeof media !== 'object') {
    return undefined;
  }
  const normalized = { ...media };
  const entryImages = Array.isArray(normalized.entry_images)
    ? normalized.entry_images.filter((value) => typeof value === 'string' && value.trim())
    : [];
  if (entryImages.length > 0) {
    normalized.entry_images = entryImages.slice(0, 4);
    if (!normalized.entry_image_url) {
      normalized.entry_image_url = normalized.entry_images[0];
    }
  }
  if (!normalized.entry_images || normalized.entry_images.length === 0) {
    delete normalized.entry_images;
  }
  return Object.keys(normalized).length > 0 ? normalized : undefined;
}

/**
 * Map a Session document (with attached user/lot) to the mobile history summary DTO.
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
 * Resource-level authorization.
 */
function canAccessSession(req, session) {
  const role = req.user && req.user.role;
  if (role === 'admin' || role === 'kiosk') return true;
  const sessionUserId = session && (session.user_id || (session.toObject && session.toObject().user_id));
  return !!req.user && req.user.id != null && String(sessionUserId) === String(req.user.id);
}

// Helper: append event to session
function pushSessionEvent(session, type, payload = {}) {
  if (!session.events) session.events = [];
  session.events.push({ type, timestamp: new Date(), payload });
}

// Helper: atomically decrement lot ongoing_count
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

/** Run callback with a Mongo session/transaction. */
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

// Helper: atomically increment lot ongoing_count if under capacity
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

// Helper: populate sessions array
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

    // IMPROVEMENT from Snippet 2: Media normalization
    const normalizedMedia = normalizeSessionMedia(sessionData.media);
    if (normalizedMedia) {
      sessionData.media = normalizedMedia;
    } else {
      delete sessionData.media;
    }

    if (!sessionData.lot_id) return res.status(400).json({ message: 'Missing lot_id' });
    if (!sessionData.RFID) return res.status(400).json({ message: 'Missing RFID' });
    if (!sessionData.gate_id || !String(sessionData.gate_id).trim()) return res.status(400).json({ message: 'Missing gate_id' });

    const lot = await Lot.findOne({ lot_id: sessionData.lot_id });
    if (!lot) return res.status(404).json({ message: 'Lot not found' });

    const gateId = String(sessionData.gate_id).trim();
    const lotLean = lot.toObject ? lot.toObject() : lot;
    const gate = getGateFromLot(lotLean, gateId);
    if (!gate) return res.status(400).json({ message: 'Gate not found in this lot', gate_id: gateId });
    sessionData.gate_id = gateId;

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
        if (!user) return res.status(404).json({ message: 'User not found' });
      } else {
        const gc = await GuestCard.findOne({ card_id: sessionData.RFID, status: 'active' });
        if (!gc) return res.status(400).json({ message: 'RFID must be a guest card for guest entry. Use POST /api/sessions/entry for automatic guest/member detection.' });
        const guestUserId = configService.get('default_guest_user_id');
        if (!guestUserId) return res.status(500).json({ message: 'DEFAULT_GUEST_USER_ID is not configured' });
        user = await User.findOne({ user_id: guestUserId });
        if (!user) return res.status(500).json({ message: 'Configured DEFAULT_GUEST_USER_ID user not found' });
      }
      membershipActiveAtEntry = false;
    } else {
      user = await SessionService.resolveUserFromRfid(sessionData.RFID, { user_id: sessionData.user_id });
      membershipActiveAtEntry = SessionService.isMembershipActive(user);
    }

    let existingSession;
    if (entryMode === 'guest') {
      existingSession = await Session.findOne({ RFID: sessionData.RFID, lot_id: lot.lot_id, status: 'ongoing' });
      if (existingSession) return res.status(409).json({ message: 'Card already has an active session in this lot', data: { existing_session_id: existingSession.session_id } });
    } else {
      existingSession = await Session.findOne({ user_id: user.user_id, lot_id: lot.lot_id, status: 'ongoing' });
      if (existingSession) return res.status(409).json({ message: 'User already has an active session in this lot', data: { existing_session_id: existingSession.session_id } });
    }

    const lotAfterIncrement = await incrementLotOngoingCountIfUnderCapacity(lot.lot_id);
    if (!lotAfterIncrement) return res.status(409).json({ message: 'Lot is full' });

    const session = new Session({
      ...sessionData,
      user_id: user.user_id,
      lot_id: lot.lot_id,
      membership_covered_at_entry: membershipActiveAtEntry,
      ...(entryMode === 'guest' ? { bill: { currency: 'VND', status: 'unpaid', amount: 0 } } : {}),
      events: [{ type: 'entry', timestamp: new Date(), payload: { gate_id: sessionData.gate_id, device_id: sessionData.device_id } }]
    });

    const newSession = await session.save();
    const durationMs = configService.get('gate_open_duration_ms');
    mqttService.publish(`gates/${gateId}/control`, { command: 'open_gate', params: { duration_ms: durationMs } });

    // IMPROVEMENT from Snippet 1: Audit Log
    const createdPlain = newSession.toObject ? newSession.toObject() : { ...newSession };
    await auditLog.record(req, 'create', 'session', null, createdPlain);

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

    return res.status(201).json({ message: 'Session created successfully', data: resp });
  } catch (error) {
    if (error && error.code === 11000) return res.status(409).json({ message: 'Active session already exists in this lot' });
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

    // IMPROVEMENT from Snippet 2: Role-based response
    const responseData = isOperatorRole(req)
      ? populated
      : populated.map(mapSessionToMobileSummary);

    return res.status(200).json({
      message: 'Sessions retrieved successfully',
      data: responseData,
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
    const { session_id } = req.params;
    const sidErr = validateSessionId(session_id);
    if (sidErr) return res.status(400).json({ message: sidErr });

    // IMPROVEMENT from Snippet 2: Operator check
    const session = isOperatorRole(req)
      ? await Session.findOne({ session_id })
      : await Session.findOne({ session_id }).select('-events');

    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (!canAccessSession(req, session)) return res.status(403).json({ message: 'Not authorized' });

    const [user, lot] = await Promise.all([
      session.user_id ? User.findOne({ user_id: session.user_id }).lean() : null,
      session.lot_id ? Lot.findOne({ lot_id: session.lot_id }).lean() : null
    ]);

    const resp = (session.toObject && session.toObject()) || session;
    resp.user = user || null;
    resp.lot = lot || null;

    // IMPROVEMENT from Snippet 2: Role-based response
    const responseData = isOperatorRole(req) ? resp : mapSessionToMobileDetail(resp);
    return res.status(200).json({ message: 'Session retrieved successfully', data: responseData });
  } catch (error) { next(error); }
};

// Update Session
const updateSession = async (req, res, next) => {
  try {
    const { session_id } = req.params;
    const updateData = req.body || {};
    const sidErr = validateSessionId(session_id);
    if (sidErr) return res.status(400).json({ message: sidErr });

    const existingSession = await Session.findOne({ session_id });
    if (!existingSession) return res.status(404).json({ message: 'Session not found' });
    if (!canAccessSession(req, existingSession)) return res.status(403).json({ message: 'Not authorized' });

    const oldPlain = existingSession.toObject ? existingSession.toObject() : { ...existingSession };
    const isPrivileged = req.user && (req.user.role === 'admin' || req.user.role === 'kiosk');
    if (isPrivileged && updateData.user_id && updateData.user_id !== existingSession.user_id) {
      const user = await User.findOne({ user_id: updateData.user_id });
      if (user) existingSession.user_id = user.user_id;
    }
    if (isPrivileged && updateData.lot_id && updateData.lot_id !== existingSession.lot_id) {
      const lot = await Lot.findOne({ lot_id: updateData.lot_id });
      if (lot) existingSession.lot_id = lot.lot_id;
    }
    Object.keys(updateData).forEach(key => {
      if (key === 'session_id' || key === 'user_id' || key === 'lot_id') return;
      if (ALLOWED_UPDATE_FIELDS.includes(key)) existingSession[key] = updateData[key];
    });
    const saved = await existingSession.save();

    // IMPROVEMENT from Snippet 1: Audit Log
    const newPlain = saved.toObject ? saved.toObject() : { ...saved };
    await auditLog.record(req, 'update', 'session', oldPlain, newPlain);

    const [user, lot] = await Promise.all([
      saved.user_id ? User.findOne({ user_id: saved.user_id }).lean() : null,
      saved.lot_id ? Lot.findOne({ lot_id: saved.lot_id }).lean() : null
    ]);
    const resp = (saved.toObject && saved.toObject()) || saved;
    resp.user = user || null;
    resp.lot = lot || null;
    return res.status(200).json({ message: 'Session updated successfully', data: resp });
  } catch (error) { next(error); }
};

// Delete Session
const deleteSession = async (req, res, next) => {
  try {
    const { session_id } = req.params;
    const sidErr = validateSessionId(session_id);
    if (sidErr) return res.status(400).json({ message: sidErr });

    const session = await Session.findOne({ session_id });
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (!canAccessSession(req, session)) return res.status(403).json({ message: 'Not authorized' });
    if (session.status === 'ongoing') return res.status(400).json({ message: 'Complete session first' });

    // IMPROVEMENT from Snippet 1: Audit Log
    const deletedPlain = session.toObject ? session.toObject() : { ...session };
    await Session.deleteOne({ session_id });
    await auditLog.record(req, 'delete', 'session', deletedPlain, null);

    return res.status(200).json({ message: 'Session deleted successfully' });
  } catch (error) { next(error); }
};

// --- Specialized Logic (Integrated from both Snippets) ---

/** Attach plate and media. */
const attachPlate = async (req, res, next) => {
  try {
    const { session_id } = req.params;
    const { license_plate, anpr = {}, media = {}, gate_id, device_id } = req.body || {};
    const sidErr = validateSessionId(session_id);
    if (sidErr) return res.status(400).json({ message: sidErr });

    const session = await Session.findOne({ session_id });
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (!canAccessSession(req, session)) return res.status(403).json({ message: 'Not authorized' });

    if (license_plate) session.license_plate = license_plate;
    if (anpr && (anpr.plate || anpr.confidence != null)) {
      session.anpr = {
        plate: anpr.plate != null ? String(anpr.plate).toUpperCase() : session.anpr?.plate,
        confidence: anpr.confidence != null ? anpr.confidence : session.anpr?.confidence,
        candidates: Array.isArray(anpr.candidates) ? anpr.candidates : session.anpr?.candidates
      };
    }
    if (media && (media.entry_image_url || media.entry_image_hash)) {
      session.media = {
        ...(session.media || {}),
        entry_image_url: media.entry_image_url || session.media?.entry_image_url,
        entry_image_hash: media.entry_image_hash || session.media?.entry_image_hash,
        entry_image_taken_at: media.entry_image_taken_at || session.media?.entry_image_taken_at
      };
    }
    if (gate_id) session.gate_id = gate_id;
    if (device_id) session.device_id = device_id;

    const threshold = configService.get('anpr_confidence_threshold');
    const plateVal = session.license_plate || session.anpr?.plate;
    const needsReview = !plateVal || (typeof session.anpr?.confidence === 'number' && session.anpr?.confidence < threshold);
    session.review = { ...(session.review || {}), needs_review: needsReview, reviewed: needsReview ? false : session.review?.reviewed || false };

    pushSessionEvent(session, 'plate_attached', { plate: session.license_plate || session.anpr?.plate, confidence: session.anpr?.confidence });
    await session.save();
    return res.status(200).json({ message: 'Plate/media attached', data: session });
  } catch (error) { next(error); }
};

/** Calculate exit bill. */
const calculateExitBill = async (req, res, next) => {
  try {
    const { session_id } = req.params;
    const { amount, rate_per_hour, media = {} } = req.body || {};
    const session = await Session.findOne({ session_id });
    if (!session) return res.status(404).json({ message: 'Session not found' });

    if (session.bill && session.bill.calculated_at && session.bill.status === 'unpaid') {
      return res.status(200).json({ message: 'Bill already calculated', data: { session_id, bill: session.bill, requires_payment: Number(session.bill.amount || 0) > 0, end_time: new Date() } });
    }

    const endTime = new Date();
    const { computedAmount, currency, requirePayment, amountSource, ratePerHourUsed } = await SessionService.computeGuestBill(session, { amount, rate_per_hour, endTime });

    if (media && (media.exit_image_url || media.exit_image_hash)) {
      session.media = { ...(session.media || {}), exit_image_url: media.exit_image_url || session.media?.exit_image_url, exit_image_hash: media.exit_image_hash || session.media?.exit_image_hash, exit_image_taken_at: new Date() };
    }

    session.bill = { ...session.bill, amount: computedAmount, status: 'unpaid', calculated_at: new Date(), currency, amount_source: amountSource, rate_per_hour_used: typeof ratePerHourUsed === 'number' ? ratePerHourUsed : undefined };
    pushSessionEvent(session, 'bill_calculated', { amount: computedAmount, requires_payment: requirePayment });
    await session.save();

    return res.status(200).json({ message: 'Bill calculated', data: { session_id: session.session_id, bill: session.bill, requires_payment: requirePayment, end_time: endTime } });
  } catch (error) { next(error); }
};

/** Process payment. */
const processPayment = async (req, res, next) => {
  try {
    const { session_id } = req.params;
    const { method, payment_data = {}, idempotency_key } = req.body || {};
    const session = await Session.findOne({ session_id });
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (session.status === 'complete') return res.status(400).json({ message: 'Session already completed' });
    if (!session.bill || session.bill.status !== 'unpaid') return res.status(400).json({ message: 'No unpaid bill found' });

    if (idempotency_key && (session.payment_idempotency_keys || []).includes(idempotency_key)) {
      return res.status(200).json({ message: 'Payment idempotent', data: { session_id: session.session_id, bill: session.bill } });
    }

    let membershipActive = session.membership_covered_at_entry === true;
    if (!membershipActive) {
      const user = await User.findOne({ user_id: session.user_id }).lean();
      membershipActive = SessionService.isMembershipActive(user);
    }
    const capHoursEnv = configService.get('max_membership_covered_hours');
    if (membershipActive && capHoursEnv > 0) {
      const durationHours = (Date.now() - (session.start_time || Date.now())) / (3600000);
      if (durationHours > capHoursEnv) membershipActive = false;
    }

    if (membershipActive) {
      session.bill.status = 'paid';
      pushSessionEvent(session, 'payment_received', { method: 'membership' });
      await session.save();
      return res.status(200).json({ message: 'Paid via membership', data: { session_id: session.session_id, bill: session.bill } });
    }

    if (!method || !isValidMethod(method)) return res.status(400).json({ message: 'Invalid method' });

    if (isGatewayMethod(method)) {
      const result = await PaymentService.initiate(session, method, payment_data);
      return res.status(200).json({ message: 'Payment initiated', data: result });
    }

    if (isCashMethod(method)) {
      if (payment_data.amount != null) {
        const billAmount = PaymentService.getBillAmount(session);
        const payAmount = Number(payment_data.amount);
        if (!Number.isNaN(payAmount) && Math.round(payAmount) !== Math.round(billAmount)) return res.status(400).json({ message: 'Amount mismatch' });
      }
      const result = PaymentService.confirmCash(session, method, payment_data);
      session.bill.receipt = { amount: session.bill.amount, method, transaction_id: result.transaction_id, createdAt: new Date(), provider: 'cash' };
      session.bill.status = 'paid';
      if (idempotency_key) {
        session.payment_idempotency_keys = session.payment_idempotency_keys || [];
        session.payment_idempotency_keys.push(idempotency_key);
      }
      pushSessionEvent(session, 'payment_received', { method: 'cash' });
      await session.save();

      // BASE Logic: Transaction Record
      try {
        await Transaction.create({
          type: "parking", amount: session.bill.amount, currency: session.bill.currency || "VND",
          user_id: session.user_id, reference_id: session.session_id, lot_id: session.lot_id,
          description: `Thanh toán gửi xe (Tiền mặt) - Session ${session.session_id}`, status: "completed",
          metadata: { method: 'cash', transaction_id: result.transaction_id }
        });
      } catch (txnErr) { logger.error('Transaction creation failed', { session_id: session.session_id, error: txnErr.message }); }

      return res.status(200).json({ message: 'Paid via cash', data: { session_id: session.session_id, bill: session.bill } });
    }
    return res.status(400).json({ message: 'Invalid payment method' });
  } catch (error) { next(error); }
};

/** Complete session. */
const completeSession = async (req, res, next) => {
  try {
    const { session_id } = req.params;
    const session = await Session.findOne({ session_id });
    if (!session || session.status === 'complete' || !session.bill || session.bill.status !== 'paid') return res.status(400).json({ message: 'Invalid state' });

    session.end_time = new Date();
    session.status = 'complete';
    pushSessionEvent(session, 'completed', { gate_id: session.gate_id });

    await runWithOptionalTransaction(async (s) => {
      await session.save(s ? { session: s } : {});
      await decrementLotOngoingCount(session.lot_id, s);
    });

    return res.status(200).json({ message: 'Session completed successfully', data: session });
  } catch (error) { next(error); }
};

const guestEntry = async (req, res, next) => {
  req.body = { ...req.body, entry_mode: 'guest' };
  return createSession(req, res, next);
};

const unifiedEntry = async (req, res, next) => {
  try {
    const { lot_id, license_plate, gate_id, device_id, media = {} } = req.body || {};
    const RFID = req.body.RFID || req.body.rfid;
    const lot = await Lot.findOne({ lot_id });
    if (!lot) return res.status(404).json({ message: 'Lot not found' });

    const user = await SessionService.resolveUserFromRfid(RFID);
    const membershipActive = SessionService.isMembershipActive(user);

    // BUG-04 fix: Check for existing ongoing session before creating a new one
    const existingSession = await Session.findOne({ user_id: user.user_id, lot_id: lot.lot_id, status: 'ongoing' });
    if (existingSession) return res.status(409).json({ message: 'User already has an active session in this lot', data: { existing_session_id: existingSession.session_id } });

    const lotAfter = await incrementLotOngoingCountIfUnderCapacity(lot_id);
    if (!lotAfter) return res.status(409).json({ message: 'Lot is full' });

    const session = new Session({
      lot_id, RFID, gate_id, device_id, license_plate, media,
      user_id: user.user_id, status: 'ongoing', start_time: new Date(),
      membership_covered_at_entry: membershipActive,
      events: [{ type: 'entry', timestamp: new Date(), payload: { gate_id, device_id } }]
    });

    await session.save();
    // BUG-09 fix: Use config value instead of hardcoded 3000ms
    const durationMs = configService.get('gate_open_duration_ms');
    mqttService.publish(`gates/${gate_id}/control`, { command: 'open_gate', params: { duration_ms: durationMs } });

    return res.status(201).json({ message: 'Entry successful', data: session, user_type: user.user_id === configService.get('default_guest_user_id') ? 'guest' : 'member' });
  } catch (error) { next(error); }
};

const lookupByPlate = async (req, res, next) => {
  try {
    const { license_plate } = req.query;
    if (!license_plate) return res.status(400).json({ message: 'license_plate required' });
    const plate = String(license_plate).trim().toUpperCase();
    const sessions = await Session.find({ status: 'ongoing', $or: [{ license_plate: plate }, { 'anpr.plate': plate }] }).select(LIST_SELECT_EXCLUDE).lean();
    const populated = await attachUserAndLotToSessions(sessions);
    return res.status(200).json({ message: 'Sessions found', data: populated });
  } catch (error) { next(error); }
};

const lookupByRfid = async (req, res, next) => {
  try {
    const { rfid, lot_id } = req.query;
    if (!rfid) return res.status(400).json({ message: 'rfid required' });
    const user = await SessionService.resolveUserFromRfid(String(rfid).trim());
    const query = { status: 'ongoing', user_id: user.user_id };
    if (lot_id) query.lot_id = lot_id;
    const sessions = await Session.find(query).select(LIST_SELECT_EXCLUDE).lean();
    const populated = await attachUserAndLotToSessions(sessions);
    return res.status(200).json({ message: 'Sessions found', data: populated });
  } catch (error) { next(error); }
};

const exitOverride = async (req, res, next) => {
  try {
    const { session_id } = req.params;
    const { reason, admin_id, amount_paid } = req.body || {};
    const session = await Session.findOne({ session_id });
    if (!session || session.status === 'complete') return res.status(400).json({ message: 'Invalid state' });

    const oldMinimal = { session_id: session.session_id, status: session.status };
    session.end_time = new Date();
    session.status = 'complete';
    if (session.bill) session.bill.status = 'paid';
    pushSessionEvent(session, 'exit_override', { reason, admin_id, amount_paid });

    await runWithOptionalTransaction(async (s) => {
      await session.save(s ? { session: s } : {});
      await decrementLotOngoingCount(session.lot_id, s);
    });

    // BASE Logic: Audit Log
    const newMinimal = { session_id: session.session_id, status: session.status };
    await auditLog.record(req, 'update', 'session', oldMinimal, newMinimal);

    return res.status(200).json({ message: 'Override complete', data: session });
  } catch (error) { next(error); }
};

/** Exit flow. */
const exitFlow = async (req, res, next) => {
  try {
    const { session_id } = req.params;
    const { payment_method, payment_data = {}, idempotency_key, exit_media = {} } = req.body || {};
    const session = await Session.findOne({ session_id });
    if (!session || session.status === 'complete') return res.status(400).json({ message: 'Invalid state' });

    const endTime = new Date();
    let computedAmount; let currency; let requirePayment;

    if (session.bill && session.bill.calculated_at) {
      computedAmount = Number(session.bill.amount || 0);
      currency = session.bill.currency || 'VND';
      requirePayment = computedAmount > 0 && session.bill.status !== 'paid';
    } else {
      const result = await SessionService.computeGuestBill(session, { endTime });
      computedAmount = result.computedAmount; currency = result.currency; requirePayment = result.requirePayment;
      session.bill = { ...session.bill, amount: computedAmount, status: requirePayment ? 'unpaid' : 'paid', calculated_at: new Date(), currency };
      pushSessionEvent(session, 'bill_calculated', { amount: computedAmount, requires_payment: requirePayment });
    }

    if (exit_media && (exit_media.exit_image_url || exit_media.exit_image_hash)) {
      session.media = { ...(session.media || {}), exit_image_url: exit_media.exit_image_url || session.media?.exit_image_url, exit_image_hash: exit_media.exit_image_hash || session.media?.exit_image_hash, exit_image_taken_at: new Date() };
    }

    if (requirePayment && payment_method && isCashMethod(payment_method)) {
      const result = PaymentService.confirmCash(session, payment_method, payment_data);
      session.bill.receipt = { amount: computedAmount, method: payment_method, transaction_id: result.transaction_id, createdAt: new Date(), provider: 'cash' };
      session.bill.status = 'paid';
      if (idempotency_key) {
        session.payment_idempotency_keys = session.payment_idempotency_keys || [];
        session.payment_idempotency_keys.push(idempotency_key);
      }
      pushSessionEvent(session, 'payment_received', { method: 'cash' });

      // BASE Logic: Transaction Record
      try {
        await Transaction.create({
          type: "parking", amount: computedAmount, currency: currency || "VND",
          user_id: session.user_id, reference_id: session.session_id, lot_id: session.lot_id,
          description: `Thanh toán gửi xe (Exit Flow) - Session ${session.session_id}`, status: "completed",
          metadata: { method: payment_method, transaction_id: result.transaction_id }
        });
      } catch (txnErr) { logger.error('Transaction creation failed', { session_id: session.session_id, error: txnErr.message }); }
    } else if (!requirePayment) {
      session.bill.status = 'paid';
      pushSessionEvent(session, 'payment_received', { method: 'membership' });
    }

    session.status = 'complete';
    session.end_time = endTime;
    pushSessionEvent(session, 'completed', { gate_id: session.gate_id });

    await runWithOptionalTransaction(async (s) => {
      await session.save(s ? { session: s } : {});
      await decrementLotOngoingCount(session.lot_id, s);
    });

    return res.status(200).json({ message: 'Exit completed', data: session });
  } catch (error) { next(error); }
};

const estimateBill = async (req, res, next) => {
  try {
    const { session_id } = req.params;
    const session = await Session.findOne({ session_id }).lean();
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (session.membership_covered_at_entry) return res.status(200).json({ message: 'Estimated bill', data: { amount: 0, currency: 'VND', covered_by_membership: true, duration_minutes: Math.floor((Date.now() - new Date(session.start_time).getTime()) / 60000) } });
    const durationMs = Math.max(0, Date.now() - new Date(session.start_time).getTime());
    let rate = Number(configService.get('rate_per_hour'));
    let currency = (session.bill && session.bill.currency) || 'VND';
    if (!(rate > 0)) {
      const resolved = await SessionService.resolveGuestRate(currency);
      rate = resolved.rate;
      currency = resolved.currency;
    }
    const amount = Math.ceil(durationMs / 3600000) * (rate > 0 ? rate : 0);
    return res.status(200).json({ message: 'Estimated bill', data: { amount, currency, duration_minutes: Math.floor(durationMs / 60000), rate_per_hour: rate } });
  } catch (error) { next(error); }
};

const updatePlate = async (req, res, next) => {
  try {
    const { session_id } = req.params;
    const { license_plate } = req.body || {};
    // BUG-03 fix: Validate license_plate before calling toUpperCase()
    if (!license_plate || typeof license_plate !== 'string') {
      return res.status(400).json({ message: 'license_plate is required' });
    }
    const session = await Session.findOneAndUpdate({ session_id }, { license_plate: license_plate.toUpperCase() }, { new: true });
    if (!session) return res.status(404).json({ message: 'Session not found' });
    return res.status(200).json({ data: session });
  } catch (error) { next(error); }
};

const getStaleUnpaid = async (req, res, next) => {
  try {
    const since = new Date(Date.now() - 30 * 60 * 1000);
    const sessions = await Session.find({ status: 'ongoing', 'bill.status': 'unpaid', 'bill.calculated_at': { $lte: since } }).lean();
    const populated = await attachUserAndLotToSessions(sessions);
    return res.status(200).json({ data: populated });
  } catch (error) { next(error); }
};

module.exports = {
  createSession, getAllSessions, getSessionBySessionId, updateSession, deleteSession,
  attachPlate, calculateExitBill, processPayment, completeSession, guestEntry, unifiedEntry,
  lookupByPlate, lookupByRfid, exitOverride, exitFlow, estimateBill, updatePlate, getStaleUnpaid
};
