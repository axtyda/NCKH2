// controllers/SessionController.js
const Session = require('../models/Session');
const User = require('../models/User');
const Lot = require('../models/Lot');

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
    if (!sessionData.user_id) {
      return res.status(400).json({ message: 'Missing user_id' });
    }
    if (!sessionData.lot_id) {
      return res.status(400).json({ message: 'Missing lot_id' });
    }
    if (!sessionData.RFID) {
      return res.status(400).json({ message: 'Missing RFID' });
    }
    if (!sessionData.license_plate) {
      return res.status(400).json({ message: 'Missing license_plate' });
    }

    // Validate user existence by user_id (custom string field)
    const user = await User.findOne({ user_id: sessionData.user_id });
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Validate lot existence by lot_id (custom string field)
    const lot = await Lot.findOne({ lot_id: sessionData.lot_id });
    if (!lot) {
      return res.status(404).json({ message: 'Lot not found' });
    }

    // Create session, ensure we store user_id/lot_id as string from the confirmed records
    const session = new Session({
      ...sessionData,
      user_id: user.user_id,
      lot_id: lot.lot_id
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

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 10);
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
