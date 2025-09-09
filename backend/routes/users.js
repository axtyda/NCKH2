const express = require("express");
const { listUsers, getUserById, createUser, updateUser, deleteUser, getUserByUID, updateUserByUID, deleteUserByUID } = require("../controllers/UserController");

const router = express.Router();

router.get("/", listUsers);
router.get("/:uid", getUserByUID);
// Switch CRUD to UID-based endpoints
router.put("/:uid", updateUserByUID);
router.delete("/:uid", deleteUserByUID);
// Optional: keep by-id read for compatibility; can be removed if not needed
router.get("/:id", getUserById);
router.post("/", createUser);

module.exports = router;


