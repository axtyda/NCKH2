const express = require('express');
const router = express.Router();
const {
  getAllSessions,
  getSessionBySessionId,
  createSession,
  updateSession,
  deleteSession,
  attachPlate,
  calculateExitBill,
  processPayment,
  completeSession,
  guestEntry,
  lookupByPlate,
  exitOverride,
  exitFlow,
  estimateBill,
  updatePlate,
  getStaleUnpaid
} = require('../controllers/SessionController');

router.get('/', getAllSessions);
router.get('/lookup-by-plate', lookupByPlate);
router.get('/stale-unpaid', getStaleUnpaid);
router.post('/guest-entry', guestEntry);

router.get('/:session_id/estimate-bill', estimateBill);
router.get('/:session_id', getSessionBySessionId);
router.put('/:session_id', updateSession);
router.delete('/:session_id', deleteSession);
router.post('/:session_id/attach-plate', attachPlate);
router.post('/:session_id/update-plate', updatePlate);
router.post('/:session_id/calculate-bill', calculateExitBill);
router.post('/:session_id/payment', processPayment);
router.post('/:session_id/complete', completeSession);
router.post('/:session_id/exit-override', exitOverride);
router.post('/:session_id/exit', exitFlow);

module.exports = router;