const express = require("express");
const { getC, createC } = require("../controllers/CController");

const router = express.Router();

router.get("/", getC);
router.post("/", createC);

module.exports = router;


