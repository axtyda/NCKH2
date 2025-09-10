const express = require('express');
const router = express.Router();
const {
  getAllSessions,
  getSessionBySessionId,
  createSession,
  updateSession,
  deleteSession
} = require('../controllers/SessionController');

router.get('/', getAllSessions); 
router.get('/:id', getSessionBySessionId); 
router.post('/', createSession); 
router.put('/:id', updateSession); 
router.delete('/:id', deleteSession); 

module.exports = router;