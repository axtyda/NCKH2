const express = require("express");
const { getA, createA } = require("../controllers/AController");

const router = express.Router();

router.get("/", getA);
router.post("/", createA);

module.exports = router;


