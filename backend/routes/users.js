const express = require("express");
const {
  listUsers,
  createUser,
  getUserByUID,
  updateUserByUID,
  deleteUserByUID,
  grantMembership,
  assignRfid,
} = require("../controllers/UserController");
const { requireAdmin } = require("../middleware/auth");

const router = express.Router();

router.get("/", listUsers);
router.post("/", requireAdmin, createUser);
// Admin-only: grant membership and assign RFID (more specific than /:uid)
router.post("/:uid/grant-membership", requireAdmin, grantMembership);
router.post("/:uid/assign-rfid", requireAdmin, assignRfid);
router.get("/:uid", getUserByUID);
router.put("/:uid", requireAdmin, updateUserByUID);
router.delete("/:uid", requireAdmin, deleteUserByUID);

module.exports = router;


