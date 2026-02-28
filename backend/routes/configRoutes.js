/**
 * Runtime config API (admin-only).
 * GET /api/config — effective config with sensitive keys masked.
 * PATCH /api/config — update any key; response includes requires_restart / requires_auth_reconfirm.
 */
const express = require('express');
const router = express.Router();
const ConfigController = require('../controllers/ConfigController');

router.get('/', ConfigController.getEffectiveConfig);
router.patch('/', ConfigController.patchConfig);

module.exports = router;
