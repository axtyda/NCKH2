const express = require('express');
const {
    createLot,
    getAllLots,
    getLotByLotId,
    updateLot,
    deleteLot
} = require('../controllers/LotController');  

const router = express.Router();

// Create a new lot
router.post('/', createLot);

// Get all lots with pagination
router.get('/', getAllLots);

// Get lot by lot_id
router.get('/:lot_id', getLotByLotId);

// Update lot by lot_id
router.put('/:lot_id', updateLot);

// Delete lot by lot_id
router.delete('/:lot_id', deleteLot);

module.exports = router;