const Session = require('../models/Session'); 

// Create
const createSession = async (req, res) => {
    try {
        const sessionData = req.body;
        const session = new Session(sessionData);
        const newSession = await session.save();
        res.status(201).json({
            message: 'Session created successfully',
            data: newSession
        });
    } catch (error) {
        res.status(400).json({
            message: 'Error creating session',
            error: error.message
        });
    }
};

// Get All
const getAllSessions = async (req, res) => {
    try {
        const sessions = await Session.find().populate('user_id lot_id');
        res.status(200).json({
            message: 'Sessions retrieved successfully',
            data: sessions
        });
    } catch (error) {
        res.status(500).json({
            message: 'Error retrieving sessions',
            error: error.message
        });
    }
};

// Get By ID
const getSessionById = async (req, res) => {
    try {
        const session = await Session.findById(req.params.id).populate('user_id lot_id');
        if (!session) {
            return res.status(404).json({
                message: 'Session not found'
            });
        }
        res.status(200).json({
            message: 'Session retrieved successfully',
            data: session
        });
    } catch (error) {
        res.status(500).json({
            message: 'Error retrieving session',
            error: error.message
        });
    }
};

// Update
const updateSession = async (req, res) => {
    try {
        const session = await Session.findByIdAndUpdate(
            req.params.id,
            req.body,
            { new: true, runValidators: true }
        ).populate('user_id lot_id');
        if (!session) {
            return res.status(404).json({
                message: 'Session not found'
            });
        }
        res.status(200).json({
            message: 'Session updated successfully',
            data: session
        });
    } catch (error) {
        res.status(400).json({
            message: 'Error updating session',
            error: error.message
        });
    }
};

// Delete
const deleteSession = async (req, res) => {
    try {
        const session = await Session.findByIdAndDelete(req.params.id);
        if (!session) {
            return res.status(404).json({
                message: 'Session not found'
            });
        }
        res.status(200).json({
            message: 'Session deleted successfully'
        });
    } catch (error) {
        res.status(500).json({
            message: 'Error deleting session',
            error: error.message
        });
    }
};

module.exports = {
    createSession,
    getAllSessions,
    getSessionById,
    updateSession,
    deleteSession
};