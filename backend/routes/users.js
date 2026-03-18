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
// Auth temporarily removed

const router = express.Router();

router.get("/", listUsers);
router.post("/", createUser);
router.post("/:uid/grant-membership", grantMembership);
router.post("/:uid/assign-rfid", assignRfid);
router.get("/:uid", getUserByUID);
router.put("/:uid", updateUserByUID);
router.delete("/:uid", deleteUserByUID);

module.exports = router;


