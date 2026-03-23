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

const { getGateFromLot } = require('../lib/lotHelpers');
const mqttService = require('../services/mqttService');
const configService = require('../services/configService');

/** Allowed sort fields for getAllSessions (user-controlled sort_by is validated against this). */
const ALLOWED_SORT_FIELDS = ['createdAt', 'updatedAt', 'start_time', 'end_time', 'session_id', 'status'];
const LIST_SELECT_EXCLUDE = '-events -media';
const USER_SAFE_SELECT = '-password';
const SESSION_ID_REGEX = /^SES[a-zA-Z0-9]+$/;
const SESSION_ID_MAX_LEN = 32;
const ALLOWED_UPDATE_FIELDS = ['license_plate', 'gate_id', 'device_id', 'review', 'anpr', 'media'];

function validateSessionId(session_id) {
  if (!session_id || typeof session_id !== 'string') return 'Missing or invalid session_id';
  const trimmed = session_id.trim();
  if (trimmed.length > SESSION_ID_MAX_LEN) return 'session_id too long';
  if (!SESSION_ID_REGEX.test(trimmed)) return 'session_id must match format SES + alphanumeric';
  return null;
}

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

function canAccessSession(req, session) {
  const role = req.user && req.user.role;
  if (role === 'admin' || role === 'kiosk') return true;
  const sessionUserId = session && (session.user_id || (session.toObject && session.toObject().user_id));
  return !!req.user && req.user.id != null && String(sessionUserId) === String(req.user.id);
}

function isOperatorRole(req) {
  const role = req.user && req.user.role;
  return role === 'admin' || role === 'kiosk';
}

function pushSessionEvent(session, type, payload = {}) {
  if (!session.events) session.events = [];
  session.events.push({ type, timestamp: new Date(), payload });
}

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

// --- ADMINISTRATIVE CRUD (Kept from current branch) ---

const createSession = async (req, res, next) => {
  try {
    logger.info('Create session', { requestId: req.id, method: req.method, path: req.originalUrl });
    const sessionData = req.body || {};
    const entryMode = sessionData.entry_mode || 'auto';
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

    let user;
    let membershipActiveAtEntry = false;

    if (entryMode === 'guest') {
      if (sessionData.user_id) {
        user = await User.findOne({ user_id: sessionData.user_id });
        if (!user) return res.status(404).json({ message: 'User not found' });
      } else {
        const gc = await GuestCard.findOne({ card_id: sessionData.RFID, status: 'active' });
        if (!gc) return res.status(400).json({ message: 'RFID must be a guest card for guest entry.' });
        const guestUserId = configService.get('default_guest_user_id');
        user = await User.findOne({ user_id: guestUserId });
        if (!user) return res.status(500).json({ message: 'Configured DEFAULT_GUEST_USER_ID user not found' });
      }
      membershipActiveAtEntry = false;
    } else {
      user = await SessionService.resolveUserFromRfid(sessionData.RFID, { user_id: sessionData.user_id });
      membershipActiveAtEntry = SessionService.isMembershipActive(user);
    }

    const existingSession = await Session.findOne({ 
      ...(entryMode === 'guest' ? { RFID: sessionData.RFID } : { user_id: user.user_id }),
      lot_id: lot.lot_id, 
      status: 'ongoing' 
    });
    if (existingSession) return res.status(409).json({ message: 'Active session already exists', data: { existing_session_id: existingSession.session_id } });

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
    
    // Attempt gate open
    const durationMs = configService.get('gate_open_duration_ms');
    mqttService.publish(`gates/${gateId}/control`, { command: 'open_gate', params: { duration_ms: durationMs } });

    const resp = (newSession.toObject && newSession.toObject()) || newSession;
    resp.user = user;
    resp.lot = lot;

    return res.status(201).json({ message: 'Session created successfully', data: resp });
  } catch (error) {
    if (error && error.code === 11000) return res.status(409).json({ message: 'Active session already exists' });
    next(error);
  }
};

const getAllSessions = async (req, res, next) => {
  try {
    const { status, user_id, lot_id, page = 1, limit = 10, sort_by: rawSortBy = 'createdAt', sort_order = 'desc' } = req.query;
    const query = {};
    if (status) query.status = status;
    if (user_id) query.user_id = user_id;
    if (lot_id) query.lot_id = lot_id;
    if (req.user && req.user.role !== 'admin' && req.user.role !== 'kiosk') query.user_id = req.user.id;

    const sort_by = ALLOWED_SORT_FIELDS.includes(rawSortBy) ? rawSortBy : 'createdAt';
    const sort = { [sort_by]: sort_order === 'asc' ? 1 : -1 };

    const pageNum = parsePage(page, 1);
    const { limit: limitNum } = parseLimit(limit, 10);
    const skip = (pageNum - 1) * limitNum;

    const [sessions, total] = await Promise.all([
      Session.find(query).select(LIST_SELECT_EXCLUDE).sort(sort).skip(skip).limit(limitNum),
      Session.countDocuments(query)
    ]);

    const populated = await attachUserAndLotToSessions(sessions);
    const responseData = isOperatorRole(req) ? populated : populated.map(mapSessionToMobileSummary);

    return res.status(200).json({
      message: 'Sessions retrieved successfully',
      data: responseData,
      pagination: { current_page: pageNum, total_pages: Math.ceil(total / limitNum), total_items: total, items_per_page: limitNum }
    });
  } catch (error) { next(error); }
};

const getSessionBySessionId = async (req, res, next) => {
  try {
    const { session_id } = req.params;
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
    resp.user = user; resp.lot = lot;
    const responseData = isOperatorRole(req) ? resp : mapSessionToMobileDetail(resp);
    return res.status(200).json({ message: 'Session retrieved successfully', data: responseData });
  } catch (error) { next(error); }
};

const updateSession = async (req, res, next) => {
  try {
    const { session_id } = req.params;
    const updateData = req.body || {};
    const existingSession = await Session.findOne({ session_id });
    if (!existingSession) return res.status(404).json({ message: 'Session not found' });
    if (!canAccessSession(req, existingSession)) return res.status(403).json({ message: 'Not authorized' });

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
      if (ALLOWED_UPDATE_FIELDS.includes(key)) existingSession[key] = updateData[key];
    });

    const saved = await existingSession.save();
    return res.status(200).json({ message: 'Session updated successfully', data: saved });
  } catch (error) { next(error); }
};

const deleteSession = async (req, res, next) => {
  try {
    const { session_id } = req.params;
    const session = await Session.findOne({ session_id });
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (!canAccessSession(req, session)) return res.status(403).json({ message: 'Not authorized' });
    if (session.status === 'ongoing') return res.status(400).json({ message: 'Cannot delete ongoing session' });

    await Session.deleteOne({ session_id });
    return res.status(200).json({ message: 'Session deleted successfully' });
  } catch (error) { next(error); }
};

// --- SPECIALIZED AI/ENTRY-EXIT LOGIC (Adopted from Camera Branch) ---

const attachPlate = async (req, res, next) => {
  try {
    const { session_id } = req.params;
    const { license_plate, anpr = {}, media = {}, gate_id, device_id } = req.body || {};
    const session = await Session.findOne({ session_id });
    if (!session) return res.status(404).json({ message: 'Session not found' });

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

    const confidence = session.anpr?.confidence;
    const threshold = configService.get('anpr_confidence_threshold') || 0.8;
    const needsReview = !session.license_plate || (typeof confidence === 'number' && confidence < threshold);
    session.review = { ...session.review, needs_review: needsReview, reviewed: needsReview ? false : session.review?.reviewed || false };

    pushSessionEvent(session, 'plate_attached', { plate: session.license_plate || session.anpr?.plate, confidence: session.anpr?.confidence });
    const saved = await session.save();
    return res.status(200).json({ message: 'Plate/media attached', data: saved });
  } catch (error) { next(error); }
};

const calculateExitBill = async (req, res, next) => {
  try {
    const { session_id } = req.params;
    const { amount, rate_per_hour, media = {} } = req.body || {};
    const session = await Session.findOne({ session_id });
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (session.status === 'complete') return res.status(400).json({ message: 'Already completed' });

    if (session.bill && session.bill.status === 'unpaid' && session.bill.calculated_at) {
      return res.status(200).json({ message: 'Bill already calculated', data: { session_id, bill: session.bill, requires_payment: Number(session.bill.amount || 0) > 0, end_time: new Date() } });
    }

    const endTime = new Date();
    const { computedAmount, currency, requirePayment, amountSource, ratePerHourUsed } = await SessionService.computeGuestBill(session, { amount, rate_per_hour, endTime });
    
    if (media && (media.exit_image_url || media.exit_image_hash)) {
      session.media = { ...(session.media || {}), exit_image_url: media.exit_image_url, exit_image_hash: media.exit_image_hash, exit_image_taken_at: new Date() };
    }

    session.bill = { ...session.bill, amount: computedAmount, status: 'unpaid', calculated_at: new Date(), currency, amount_source: amountSource, rate_per_hour_used: ratePerHourUsed };
    pushSessionEvent(session, 'bill_calculated', { amount: computedAmount, requires_payment: requirePayment });
    await session.save();

    return res.status(200).json({ message: 'Bill calculated', data: { session_id, bill: session.bill, requires_payment: requirePayment, end_time: endTime } });
  } catch (error) { next(error); }
};

const processPayment = async (req, res, next) => {
  try {
    const { session_id } = req.params;
    const { payment_method, payment_data = {} } = req.body || {};
    const session = await Session.findOne({ session_id });
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (session.status === 'complete') return res.status(400).json({ message: 'Already completed' });

    const result = await PaymentService.processDirect(session, payment_method, payment_data);
    return res.status(200).json({ message: 'Payment processed', data: result });
  } catch (error) { next(error); }
};

const completeSession = async (req, res, next) => {
  try {
    const { session_id } = req.params;
    const { gate_id } = req.body || {};
    const session = await Session.findOne({ session_id });
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (session.status === 'complete') return res.status(400).json({ message: 'Already completed' });
    if (session.bill && session.bill.status !== 'paid') return res.status(400).json({ message: 'Bill is unpaid' });

    session.status = 'complete';
    session.end_time = new Date();
    if (gate_id) session.gate_id = gate_id;
    pushSessionEvent(session, 'completed', { gate_id });

    let lotAfter = null;
    await runWithOptionalTransaction(async (s) => {
      await session.save(s ? { session: s } : {});
      lotAfter = await decrementLotOngoingCount(session.lot_id, s);
    });

    return res.status(200).json({ message: 'Session completed', data: session });
  } catch (error) { next(error); }
};

const guestEntry = async (req, res, next) => {
  try {
    const { lot_id, RFID, gate_id, device_id, license_plate, media = {} } = req.body || {};
    const lot = await Lot.findOne({ lot_id });
    if (!lot) return res.status(404).json({ message: 'Lot not found' });

    const existing = await Session.findOne({ RFID, lot_id, status: 'ongoing' });
    if (existing) return res.status(409).json({ message: 'Card in use', data: { session_id: existing.session_id } });

    const lotAfter = await incrementLotOngoingCountIfUnderCapacity(lot_id);
    if (!lotAfter) return res.status(409).json({ message: 'Lot is full' });

    const guestUserId = configService.get('default_guest_user_id');
    const session = new Session({
      lot_id, RFID, gate_id, device_id, license_plate, media,
      user_id: guestUserId, status: 'ongoing', start_time: new Date(), entry_mode: 'guest',
      bill: { status: 'unpaid', amount: 0, currency: 'VND' },
      events: [{ type: 'entry', timestamp: new Date(), payload: { gate_id, device_id } }]
    });

    await session.save();
    mqttService.publish(`gates/${gate_id}/control`, { command: 'open_gate', params: { duration_ms: 3000 } });

    return res.status(201).json({ message: 'Guest entry successful', data: session });
  } catch (error) { next(error); }
};

const unifiedEntry = async (req, res, next) => {
  try {
    const { lot_id, license_plate, gate_id, device_id, media = {} } = req.body || {};
    const RFID = req.body.RFID || req.body.rfid;
    const lot = await Lot.findOne({ lot_id });
    if (!lot) return res.status(404).json({ message: 'Lot not found' });

    const user = await SessionService.resolveUserFromRfid(RFID);
    const membershipActive = SessionService.isMembershipActive(user);

    const lotAfter = await incrementLotOngoingCountIfUnderCapacity(lot_id);
    if (!lotAfter) return res.status(409).json({ message: 'Lot is full' });

    const session = new Session({
      lot_id, RFID, gate_id, device_id, license_plate, media,
      user_id: user.user_id, status: 'ongoing', start_time: new Date(),
      membership_covered_at_entry: membershipActive,
      events: [{ type: 'entry', timestamp: new Date(), payload: { gate_id, device_id } }]
    });

    await session.save();
    mqttService.publish(`gates/${gate_id}/control`, { command: 'open_gate', params: { duration_ms: 3000 } });

    return res.status(201).json({ message: 'Entry successful', data: session, user_type: user.user_id === configService.get('default_guest_user_id') ? 'guest' : 'member' });
  } catch (error) { next(error); }
};

const lookupByPlate = async (req, res, next) => {
  try {
    const { lot_id, plate } = req.query;
    const session = await Session.findOne({ lot_id, $or: [{ license_plate: plate }, { 'anpr.plate': plate }], status: 'ongoing' }).lean();
    if (!session) return res.status(404).json({ message: 'Active session not found for plate' });
    const populated = await attachUserAndLotToSessions([session]);
    return res.status(200).json({ data: populated[0] });
  } catch (error) { next(error); }
};

const lookupByRfid = async (req, res, next) => {
  try {
    const { lot_id, rfid } = req.query;
    const session = await Session.findOne({ lot_id, RFID: rfid, status: 'ongoing' }).lean();
    if (!session) return res.status(404).json({ message: 'Active session not found for RFID' });
    const populated = await attachUserAndLotToSessions([session]);
    return res.status(200).json({ data: populated[0] });
  } catch (error) { next(error); }
};

const exitOverride = async (req, res, next) => {
  try {
    const { session_id } = req.params;
    const { reason } = req.body || {};
    const session = await Session.findOne({ session_id });
    if (!session) return res.status(404).json({ message: 'Session not found' });

    session.status = 'complete';
    session.end_time = new Date();
    session.review = { ...session.review, reviewed: true, notes: (session.review?.notes || '') + ` [Override: ${reason || 'Manual'}]` };
    pushSessionEvent(session, 'exit_override', { reason });

    await runWithOptionalTransaction(async (s) => {
      await session.save(s ? { session: s } : {});
      await decrementLotOngoingCount(session.lot_id, s);
    });

    return res.status(200).json({ message: 'Session override successful', data: session });
  } catch (error) { next(error); }
};

const exitFlow = async (req, res, next) => {
  try {
    const { session_id } = req.params;
    const { payment_method, payment_data = {}, idempotency_key, media = {} } = req.body || {};
    const session = await Session.findOne({ session_id });
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (session.status === 'complete') return res.status(400).json({ message: 'Already completed' });

    // logic for exit (bill, payment, gate)
    const endTime = new Date();
    const user = await User.findOne({ user_id: session.user_id });
    const membershipActive = SessionService.isMembershipActive(user);
    const { computedAmount } = await SessionService.computeGuestBill(session, { endTime });

    if (computedAmount > 0 && !membershipActive) {
      if (session.bill?.status !== 'paid' && payment_method) {
        await PaymentService.confirmCash(session, payment_method, payment_data);
      }
      if (session.bill?.status !== 'paid') return res.status(400).json({ message: 'Payment required' });
    }

    session.status = 'complete';
    session.end_time = endTime;
    if (media.exit_image_url) session.media = { ...session.media, exit_image_url: media.exit_image_url };
    
    await runWithOptionalTransaction(async (s) => {
      await session.save(s ? { session: s } : {});
      await decrementLotOngoingCount(session.lot_id, s);
    });

    mqttService.publish(`gates/${session.gate_id}/control`, { command: 'open_gate', params: { duration_ms: 3000 } });
    return res.status(200).json({ message: 'Exit successful', data: session });
  } catch (error) { next(error); }
};

const estimateBill = async (req, res, next) => {
  try {
    const { session_id } = req.params;
    const session = await Session.findOne({ session_id }).lean();
    if (!session) return res.status(404).json({ message: 'Session not found' });
    const durationMs = Math.max(0, new Date() - new Date(session.start_time));
    const hours = Math.ceil(durationMs / 3600000);
    const amount = session.membership_covered_at_entry ? 0 : hours * (configService.get('rate_per_hour') || 5000);
    return res.status(200).json({ data: { amount, duration_minutes: Math.floor(durationMs / 60000) } });
  } catch (error) { next(error); }
};

const updatePlate = async (req, res, next) => {
  try {
    const { session_id } = req.params;
    const { license_plate } = req.body;
    const session = await Session.findOneAndUpdate({ session_id }, { license_plate: license_plate.toUpperCase() }, { new: true });
    return res.status(200).json({ data: session });
  } catch (error) { next(error); }
};

const getStaleUnpaid = async (req, res, next) => {
  try {
    const threshold = new Date(Date.now() - 30 * 60 * 1000);
    const sessions = await Session.find({ status: 'ongoing', 'bill.status': 'unpaid', 'bill.calculated_at': { $lte: threshold } }).lean();
    return res.status(200).json({ data: sessions });
  } catch (error) { next(error); }
};

module.exports = {
  createSession, getAllSessions, getSessionBySessionId, updateSession, deleteSession,
  attachPlate, calculateExitBill, processPayment, completeSession, guestEntry, unifiedEntry,
  lookupByPlate, lookupByRfid, exitOverride, exitFlow, estimateBill, updatePlate, getStaleUnpaid
};
