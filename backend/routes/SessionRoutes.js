const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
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
  unifiedEntry,
  lookupByPlate,
  lookupByRfid,
  exitOverride,
  exitFlow,
  estimateBill,
  updatePlate,
  getStaleUnpaid
} = require('../controllers/SessionController');

router.use(authenticate);

router.get('/', getAllSessions);
router.get('/lookup-by-plate', lookupByPlate);
router.get('/lookup-by-rfid', lookupByRfid);
router.get('/stale-unpaid', getStaleUnpaid);
// Single entry for booth: POST with { RFID, lot_id }; server resolves guest vs member from RFID.
router.post('/entry', unifiedEntry);
router.post('/guest-entry', guestEntry);
router.post('/', createSession);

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
