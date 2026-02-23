const express = require("express");
const router = express.Router();
const { getAll, getById, create } = require("../controllers/LayoutTemplateController");

router.get("/", getAll);
router.get("/:template_id", getById);
router.post("/", create);

module.exports = router;
