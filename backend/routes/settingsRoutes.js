const express = require("express");
const { getMySettings, updateMySettings } = require("../controllers/SettingsController");

const router = express.Router();

router.get("/me", getMySettings);
router.put("/me", updateMySettings);

module.exports = router;

