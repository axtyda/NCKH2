const express = require("express");
const {
  listUsers,
  createUser,
  getUserByUID,
  updateUserByUID,
  deleteUserByUID,
  grantMembership,
  revokeMembership,
  assignRfid,
} = require("../controllers/UserController");
const { requireAdmin, allowSelfOrAdminUser } = require("../middleware/auth");

const router = express.Router();

// Listing all users is an admin-only operation (desktop admin tool).
router.get("/", requireAdmin, listUsers);
router.post("/", requireAdmin, createUser);
// Admin-only: grant membership and assign RFID (more specific than /:uid)
router.post("/:uid/grant-membership", requireAdmin, grantMembership);
router.post("/:uid/revoke-membership", requireAdmin, revokeMembership);
router.post("/:uid/assign-rfid", requireAdmin, assignRfid);
// GET/PUT :uid: self (req.user.id === uid) or admin; controller enforces allowlist for self PUT and omits password in GET
router.get("/:uid", allowSelfOrAdminUser, getUserByUID);
router.put("/:uid", allowSelfOrAdminUser, updateUserByUID);
router.delete("/:uid", requireAdmin, deleteUserByUID);

module.exports = router;


