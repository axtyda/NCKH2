const express = require('express');
const { registerCard, listGuestCards, listMembershipCards } = require('../controllers/CardController');

const router = express.Router();

// POST /api/cards/register — register a scanned RFID card (guest or membership)
router.post('/register', registerCard);

// GET /api/cards/guest — list all guest cards
router.get('/guest', listGuestCards);

// GET /api/cards/membership — list all membership cards
router.get('/membership', listMembershipCards);

module.exports = router;
