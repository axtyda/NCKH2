const express = require("express");
const { getB, createB } = require("../controllers/BController");

const router = express.Router();

router.get("/", getB);
router.post("/", createB);

module.exports = router;


