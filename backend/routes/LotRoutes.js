const express = require('express');
const {
    createLot,
    getAllLots,
    getLotByLotId,
    updateLot,
    deleteLot
} = require('../controllers/LotController');  

// Auth temporarily removed
const router = express.Router();

// Create a new lot (admin-only for audit consistency)
router.post('/', createLot);

router.get('/', getAllLots);

router.get('/:lot_id', getLotByLotId);

router.put('/:lot_id', updateLot);

router.delete('/:lot_id', deleteLot);

module.exports = router;