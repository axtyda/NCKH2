const express = require("express");
const { listUsers, createUser, getUserByUID, updateUserByUID, deleteUserByUID } = require("../controllers/UserController");

const router = express.Router();

router.get("/", listUsers);
router.get("/:uid", getUserByUID);
router.put("/:uid", updateUserByUID);
router.delete("/:uid", deleteUserByUID);
router.post("/", createUser);

module.exports = router;


