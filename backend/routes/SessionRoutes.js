const express = require('express');
const router = express.Router();
const { getAllSessions,  getSessionBySessionId,  createSession,  updateSession,  deleteSession } = require('../controllers/SessionController');

router.get('/', getAllSessions); 
router.get('/:session_id', getSessionBySessionId); 
router.post('/', createSession); 
router.put('/:session_id', updateSession); 
router.delete('/:session_id', deleteSession); 

module.exports = router;