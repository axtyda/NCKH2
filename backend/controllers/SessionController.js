// controllers/SessionController.js
const Session = require('../models/Session');
const User = require('../models/User');
const Lot = require('../models/Lot');
const NonMembership = require('../models/NonMembership');
const GuestCard = require('../models/GuestCard');
const { parseLimit, parsePage } = require('../lib/pagination');

// Helper: append event to session (mutates session.events)
function pushSessionEvent(session, type, payload = {}) {
  if (!session.events) session.events = [];
  session.events.push({ type, timestamp: new Date(), payload });
}

// Helper: atomically decrement lot ongoing_count (call when completing a session)
async function decrementLotOngoingCount(lotId) {
  await Lot.findOneAndUpdate(
    { lot_id: lotId },
    { $inc: { ongoing_count: -1 } },
    { new: false }
  );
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
const createSession = async (req, res) => {
  try {
    console.log(`${req.method} ${req.originalUrl}`);
    const sessionData = req.body || {};

    // Validate required fields
    if (!sessionData.lot_id) {
      return res.status(400).json({ message: 'Missing lot_id' });
    }
    if (!sessionData.RFID) {
      return res.status(400).json({ message: 'Missing RFID' });
    }

    // If user_id not provided, infer from RFID vs GuestCard
    let user;
    if (sessionData.user_id) {
      user = await User.findOne({ user_id: sessionData.user_id });
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }
    } else {
      // Check GuestCard first
      const gc = await GuestCard.findOne({ card_id: sessionData.RFID, status: 'active' });
      if (gc) {
        // Treat as guest: require caller to provide a guest user_id, or use a default guest account
        const guestUserId = process.env.DEFAULT_GUEST_USER_ID;
        if (!guestUserId) {
          return res.status(400).json({ message: 'Guest card used but DEFAULT_GUEST_USER_ID is not configured' });
        }
        user = await User.findOne({ user_id: guestUserId });
        if (!user) {
          return res.status(500).json({ message: 'Configured DEFAULT_GUEST_USER_ID not found' });
        }
      } else {
        // Not a guest card. Find a member with this RFID in rfid_cards
        user = await User.findOne({ rfid_cards: sessionData.RFID });
        if (!user) {
          return res.status(400).json({ message: 'Unknown RFID card' });
        }
        // Ensure only members have personal cards
        const now = new Date();
        const mp = user.membership_plan || {};
        const active = mp.status === 'yes' && (!mp.start_date || mp.start_date <= now) && (!mp.end_date || now <= mp.end_date);
        if (!active) {
          return res.status(400).json({ message: 'RFID belongs to a non-active member; use GuestCard instead' });
        }
      }
    }

    // Validate lot existence by lot_id (custom string field)
    const lot = await Lot.findOne({ lot_id: sessionData.lot_id });
    if (!lot) {
      return res.status(404).json({ message: 'Lot not found' });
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

    // Membership at entry: honour for billing (user-friendly; no charge if they had membership at entry even if it expires while parked)
    const now = new Date();
    const mp = user.membership_plan || {};
    const membershipActiveAtEntry = !!(mp.status === 'yes' && (!mp.start_date || mp.start_date <= now) && (!mp.end_date || now <= mp.end_date));

    const session = new Session({
      ...sessionData,
      user_id: user.user_id,
      lot_id: lot.lot_id,
      membership_covered_at_entry: membershipActiveAtEntry,
      events: [{ type: 'entry', timestamp: new Date(), payload: { gate_id: sessionData.gate_id, device_id: sessionData.device_id } }]
    });

    const newSession = await session.save();

    // Attach user & lot info for response
    const resp = (newSession.toObject && newSession.toObject()) || newSession;
    resp.user = user;
    resp.lot = lot;

    return res.status(201).json({
      message: 'Session created successfully',
      data: resp
    });
  } catch (error) {
    console.error('Create session error:', error);
    return res.status(500).json({
      message: 'Error creating session',
      error: error.message
    });
  }
};

// Get All Sessions
const getAllSessions = async (req, res) => {
  try {
    console.log(`${req.method} ${req.originalUrl}`);
    const {
      status,
      user_id,
      lot_id,
      page = 1,
      limit = 10,
      sort_by = 'createdAt',
      sort_order = 'desc'
    } = req.query;

    const query = {};
    if (status) query.status = status;
    if (user_id) query.user_id = user_id;
    if (lot_id) query.lot_id = lot_id;

    const sortOrder = sort_order === 'asc' ? 1 : -1;
    const sort = { [sort_by]: sortOrder };

    const pageNum = parsePage(page, 1);
    const { limit: limitNum } = parseLimit(limit, 10);
    const skip = (pageNum - 1) * limitNum;

    const [sessions, total] = await Promise.all([
      Session.find(query).sort(sort).skip(skip).limit(limitNum),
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
    console.error('Get all sessions error:', error);
    return res.status(500).json({
      message: 'Error retrieving sessions',
      error: error.message
    });
  }
};

// Get Session By Session ID
const getSessionBySessionId = async (req, res) => {
  try {
    console.log(`${req.method} ${req.originalUrl}`);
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
    console.error('Get session by session_id error:', error);
    return res.status(500).json({
      message: 'Error retrieving session',
      error: error.message
    });
  }
};

// Update Session
const updateSession = async (req, res) => {
  try {
    console.log(`${req.method} ${req.originalUrl}`);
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
    console.error('Update session error:', error);
    // validation error (mongoose)
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        message: 'Validation error updating session',
        error: error.message
      });
    }
    return res.status(500).json({
      message: 'Error updating session',
      error: error.message
    });
  }
};

// Delete Session
const deleteSession = async (req, res) => {
  try {
    console.log(`${req.method} ${req.originalUrl}`);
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
    console.error('Delete session error:', error);
    return res.status(500).json({
      message: 'Error deleting session',
      error: error.message
    });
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
const attachPlate = async (req, res) => {
  try {
    console.log(`${req.method} ${req.originalUrl}`);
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
    console.error('Attach plate error:', error);
    if (error.name === 'ValidationError') {
      return res.status(400).json({ message: 'Validation error', error: error.message });
    }
    return res.status(500).json({ message: 'Error attaching plate/media', error: error.message });
  }
};

// Calculate bill at exit: compute fee, store exit image, return bill for review
const calculateExitBill = async (req, res) => {
  try {
    console.log(`${req.method} ${req.originalUrl}`);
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

    const endTime = new Date();
    const startTime = session.start_time || new Date();
    const ms = Math.max(0, endTime - startTime);

    // Membership: honour at entry (user-friendly) or check current membership at exit
    const honourAtEntry = session.membership_covered_at_entry === true;
    let membershipActive = honourAtEntry;
    if (!honourAtEntry) {
      const user = await User.findOne({ user_id: session.user_id }).lean();
      const now = new Date();
      const mp = user && user.membership_plan ? user.membership_plan : null;
      membershipActive = !!(mp && mp.status === 'yes' && (!mp.start_date || mp.start_date <= now) && (!mp.end_date || now <= mp.end_date));
    }

    let computedAmount = 0;
    let requirePayment = true;
    if (membershipActive) {
      computedAmount = 0;
      requirePayment = false;
    } else {
      // Compute amount by provided fixed amount or hourly rate
      const providedAmount = Number(amount);
      if (providedAmount >= 0) {
        computedAmount = providedAmount;
      } else {
        // Try explicit rate_per_hour, then env, then NonMembership rate card (Option C)
        let rate = Number(rate_per_hour ?? process.env.RATE_PER_HOUR);
        let currency = (session.bill && session.bill.currency) || 'VND';
        if (!(rate > 0)) {
          const rateCard = await NonMembership.findOne({ currency: 'VND' }).sort({ createAt: -1 }).lean();
          if (rateCard && typeof rateCard.amount === 'number' && rateCard.amount > 0) {
            rate = rateCard.amount;
            currency = rateCard.currency || 'VND';
          }
        }
        if (!(rate > 0)) {
          return res.status(400).json({ message: 'Provide amount or rate_per_hour (or set RATE_PER_HOUR or create NonMembership rate card)' });
        }
        const hours = Math.ceil(ms / (60 * 60 * 1000));
        computedAmount = hours * rate;
        session.bill = { ...(session.bill || {}), currency };
      }
    }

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
      calculated_at: new Date()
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
    console.error('Calculate exit bill error:', error);
    if (error.name === 'ValidationError') {
      return res.status(400).json({ message: 'Validation error', error: error.message });
    }
    return res.status(500).json({ message: 'Error calculating bill', error: error.message });
  }
};

// Process payment for a session (idempotent when idempotency_key is provided)
const processPayment = async (req, res) => {
  try {
    console.log(`${req.method} ${req.originalUrl}`);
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
      const now = new Date();
      const mp = user && user.membership_plan ? user.membership_plan : null;
      membershipActive = !!(mp && mp.status === 'yes' && (!mp.start_date || mp.start_date <= now) && (!mp.end_date || now <= mp.end_date));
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
    console.error('Process payment error:', error);
    return res.status(500).json({ message: 'Error processing payment', error: error.message });
  }
};

// Complete session after successful payment
const completeSession = async (req, res) => {
  try {
    console.log(`${req.method} ${req.originalUrl}`);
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
    await session.save();
    await decrementLotOngoingCount(session.lot_id);

    return res.status(200).json({
      message: 'Session completed successfully',
      data: session
    });
  } catch (error) {
    console.error('Complete session error:', error);
    return res.status(500).json({ message: 'Error completing session', error: error.message });
  }
};

// Guest entry: creates a guest session with temp RFID, validates lot capacity
const guestEntry = async (req, res) => {
  try {
    console.log(`${req.method} ${req.originalUrl}`);
    const { RFID, user_id, lot_id, gate_id, device_id } = req.body || {};

    if (!RFID) {
      return res.status(400).json({ message: 'Missing RFID' });
    }
    if (!user_id) {
      return res.status(400).json({ message: 'Missing user_id' });
    }
    if (!lot_id) {
      return res.status(400).json({ message: 'Missing lot_id' });
    }

    // Validate user (guest user expected) and lot by custom ids
    const [user, lot] = await Promise.all([
      User.findOne({ user_id }),
      Lot.findOne({ lot_id })
    ]);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (!lot) return res.status(404).json({ message: 'Lot not found' });

    const existingGuest = await Session.findOne({
      user_id: user.user_id,
      lot_id: lot.lot_id,
      status: 'ongoing'
    });
    if (existingGuest) {
      return res.status(409).json({
        message: 'User already has an active session in this lot',
        data: { existing_session_id: existingGuest.session_id }
      });
    }

    const lotAfterIncrement = await incrementLotOngoingCountIfUnderCapacity(lot.lot_id);
    if (!lotAfterIncrement) {
      return res.status(409).json({ message: 'Lot is full' });
    }

    const session = new Session({
      RFID,
      user_id: user.user_id,
      lot_id: lot.lot_id,
      gate_id: gate_id || undefined,
      device_id: device_id || undefined,
      bill: { currency: 'VND', status: 'unpaid', amount: 0 },
      events: [{ type: 'entry', timestamp: new Date(), payload: { gate_id, device_id } }]
    });

    const created = await session.save();
    const resp = created.toObject ? created.toObject() : created;
    resp.user = user;
    resp.lot = lot;

    return res.status(201).json({ message: 'Guest session created', data: resp });
  } catch (error) {
    console.error('Guest entry error:', error);
    return res.status(500).json({ message: 'Error creating guest session', error: error.message });
  }
};

// Lookup ongoing session(s) by license plate (e.g. lost card / exit by plate only)
const lookupByPlate = async (req, res) => {
  try {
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
    }).lean();
    const populated = await attachUserAndLotToSessions(sessions);
    return res.status(200).json({
      message: 'Sessions found',
      data: populated
    });
  } catch (error) {
    console.error('Lookup by plate error:', error);
    return res.status(500).json({ message: 'Error looking up session', error: error.message });
  }
};

// Staff override: complete session without normal payment (lost card, dispute, etc.)
const exitOverride = async (req, res) => {
  try {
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
    await session.save();
    await decrementLotOngoingCount(session.lot_id);
    return res.status(200).json({
      message: 'Session completed (override)',
      data: session
    });
  } catch (error) {
    console.error('Exit override error:', error);
    return res.status(500).json({ message: 'Error completing session (override)', error: error.message });
  }
};

// Atomic exit: calculate bill + process payment + complete in one call
const exitFlow = async (req, res) => {
  try {
    const { session_id } = req.params;
    const { rate_per_hour, amount, payment_method, idempotency_key, exit_media = {} } = req.body || {};
    const session = await Session.findOne({ session_id });
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (session.status === 'complete') {
      return res.status(400).json({ message: 'Session already completed' });
    }

    const endTime = new Date();
    const startTime = session.start_time || new Date();
    const ms = Math.max(0, endTime - startTime);
    const honourAtEntry = session.membership_covered_at_entry === true;
    let membershipActive = honourAtEntry;
    if (!honourAtEntry) {
      const user = await User.findOne({ user_id: session.user_id }).lean();
      const now = new Date();
      const mp = user && user.membership_plan ? user.membership_plan : null;
      membershipActive = !!(mp && mp.status === 'yes' && (!mp.start_date || mp.start_date <= now) && (!mp.end_date || now <= mp.end_date));
    }

    let computedAmount = 0;
    if (!membershipActive) {
      const providedAmount = Number(amount);
      if (providedAmount >= 0) {
        computedAmount = providedAmount;
      } else {
        let rate = Number(rate_per_hour ?? process.env.RATE_PER_HOUR);
        let currency = (session.bill && session.bill.currency) || 'VND';
        if (!(rate > 0)) {
          const rateCard = await NonMembership.findOne({ currency: 'VND' }).sort({ createAt: -1 }).lean();
          if (rateCard && typeof rateCard.amount === 'number' && rateCard.amount > 0) {
            rate = rateCard.amount;
            currency = rateCard.currency || 'VND';
          }
        }
        if (!(rate > 0)) {
          return res.status(400).json({ message: 'Provide amount or rate_per_hour (or set RATE_PER_HOUR or create NonMembership rate card)' });
        }
        const hours = Math.ceil(ms / (60 * 60 * 1000));
        computedAmount = hours * rate;
        session.bill = session.bill || {}; session.bill.currency = currency;
      }
    }

    if (exit_media && (exit_media.exit_image_url || exit_media.exit_image_hash)) {
      session.media = session.media || {};
      session.media.exit_image_url = exit_media.exit_image_url || session.media.exit_image_url;
      session.media.exit_image_hash = exit_media.exit_image_hash || session.media.exit_image_hash;
      session.media.exit_image_taken_at = exit_media.exit_image_taken_at || new Date();
    }

    session.bill = {
      ...(session.bill || {}),
      amount: computedAmount,
      status: membershipActive ? 'paid' : 'unpaid',
      calculated_at: new Date()
    };
    pushSessionEvent(session, 'bill_calculated', { amount: computedAmount });

    if (!membershipActive && computedAmount > 0) {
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
    await session.save();
    await decrementLotOngoingCount(session.lot_id);

    return res.status(200).json({
      message: 'Exit completed',
      data: session
    });
  } catch (error) {
    console.error('Exit flow error:', error);
    return res.status(500).json({ message: 'Error during exit', error: error.message });
  }
};

// Pre-calculated estimated bill (running total before exit)
const estimateBill = async (req, res) => {
  try {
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
    if (!(rate > 0)) {
      const rateCard = await NonMembership.findOne({ currency: 'VND' }).sort({ createAt: -1 }).lean();
      if (rateCard && typeof rateCard.amount === 'number') rate = rateCard.amount;
    }
    const hours = Math.ceil(ms / (60 * 60 * 1000));
    const amount = hours * (rate > 0 ? rate : 0);
    return res.status(200).json({
      message: 'Estimated bill',
      data: {
        amount,
        currency: (session.bill && session.bill.currency) || 'VND',
        duration_minutes: Math.floor(ms / 60000),
        rate_per_hour: rate
      }
    });
  } catch (error) {
    console.error('Estimate bill error:', error);
    return res.status(500).json({ message: 'Error estimating bill', error: error.message });
  }
};

// Manual plate correction (e.g. ANPR mismatch)
const updatePlate = async (req, res) => {
  try {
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
    console.error('Update plate error:', error);
    return res.status(500).json({ message: 'Error updating plate', error: error.message });
  }
};

// Stale unpaid: list sessions with bill calculated but unpaid for longer than threshold (e.g. 30 min)
const getStaleUnpaid = async (req, res) => {
  try {
    const thresholdMinutes = Number(req.query.threshold_minutes) || 30;
    const since = new Date(Date.now() - thresholdMinutes * 60 * 1000);
    const sessions = await Session.find({
      status: 'ongoing',
      'bill.status': 'unpaid',
      'bill.calculated_at': { $lte: since }
    }).lean();
    const populated = await attachUserAndLotToSessions(sessions);
    return res.status(200).json({
      message: 'Stale unpaid sessions',
      data: populated,
      threshold_minutes: thresholdMinutes
    });
  } catch (error) {
    console.error('Stale unpaid error:', error);
    return res.status(500).json({ message: 'Error fetching stale unpaid', error: error.message });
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
