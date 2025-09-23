const express = require('express');
const router = express.Router();
const { getAllSessions,  getSessionBySessionId,  createSession,  updateSession,  deleteSession, attachPlate, calculateExitBill, processPayment, completeSession, guestEntry } = require('../controllers/SessionController');

router.get('/', getAllSessions); 
router.get('/:session_id', getSessionBySessionId); 
router.post('/', createSession); 
router.put('/:session_id', updateSession); 
router.delete('/:session_id', deleteSession); 
// Attach plate/media right after entry trigger
router.post('/:session_id/attach-plate', attachPlate);
// Calculate bill at exit (separate from payment)
router.post('/:session_id/calculate-bill', calculateExitBill);
// Process payment for different gateways
router.post('/:session_id/payment', processPayment);
// Complete session after successful payment
router.post('/:session_id/complete', completeSession);
// Guest entry endpoint
router.post('/guest-entry', guestEntry);

module.exports = router;