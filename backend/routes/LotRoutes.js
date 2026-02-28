const express = require('express');
const {
    createLot,
    getAllLots,
    getLotByLotId,
    updateLot,
    deleteLot
} = require('../controllers/LotController');  

const { requireAdmin } = require('../middleware/auth');
const router = express.Router();

// Create a new lot (admin-only for audit consistency)
router.post('/', requireAdmin, createLot);

// Get all lots with pagination
router.get('/', getAllLots);

// Get lot by lot_id
router.get('/:lot_id', getLotByLotId);

// Update lot by lot_id (admin-only)
router.put('/:lot_id', requireAdmin, updateLot);

// Delete lot by lot_id (admin-only)
router.delete('/:lot_id', requireAdmin, deleteLot);

module.exports = router;