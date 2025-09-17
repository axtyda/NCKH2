const User = require("../models/User");

const listUsers = async (req, res) => {
  try {
    console.log(`${req.method} ${req.originalUrl}`);
    const users = await User.find().lean();
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch users", details: String(err) });
  }
};

const getUserById = async (req, res) => {
  try {
    console.log(`${req.method} ${req.originalUrl}`);
    const { id } = req.params;
    const user = await User.findById(id).lean();
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json(user);
  } catch (err) {
    res.status(400).json({ error: "Failed to fetch user", details: String(err) });
  }
};

const createUser = async (req, res) => {
  try {
    console.log(`${req.method} ${req.originalUrl}`);
    const payload = req.body || {};
    const created = await User.create(payload);
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: "Failed to create user", details: String(err) });
  }
};

const getUserByUID = async (req, res) => {
  try {
    console.log(`${req.method} ${req.originalUrl}`);
    const { uid } = req.params;
    const user = await User.findOne({ user_id: uid }).lean();
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json(user);
  } catch (err) {
    res.status(400).json({ error: "Failed to fetch user by UID", details: String(err) });
  }
};

const updateUser = async (req, res) => {
  try {
    console.log(`${req.method} ${req.originalUrl}`);
    const { id } = req.params;
    const updates = req.body || {};

    const user = await User.findById(id);
    if (!user) return res.status(404).json({ error: "User not found" });

    // Apply updates and save to trigger pre('save') hooks (e.g., password hashing)
    user.set(updates);
    const saved = await user.save();
    res.json(saved);
  } catch (err) {
    res.status(400).json({ error: "Failed to update user", details: String(err) });
  }
};

const deleteUser = async (req, res) => {
  try {
    console.log(`${req.method} ${req.originalUrl}`);
    const { id } = req.params;
    const deleted = await User.findByIdAndDelete(id);
    if (!deleted) return res.status(404).json({ error: "User not found" });
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: "Failed to delete user", details: String(err) });
  }
};

const updateUserByUID = async (req, res) => {
  try {
    console.log(`${req.method} ${req.originalUrl}`);
    const { uid } = req.params;
    const updates = req.body || {};

    const user = await User.findOne({ user_id: uid });
    if (!user) return res.status(404).json({ error: "User not found" });

    user.set(updates);
    const saved = await user.save();
    res.json(saved);
  } catch (err) {
    res.status(400).json({ error: "Failed to update user by UID", details: String(err) });
  }
};

const deleteUserByUID = async (req, res) => {
  try {
    console.log(`${req.method} ${req.originalUrl}`);
    const { uid } = req.params;
    const deleted = await User.findOneAndDelete({ user_id: uid });
    if (!deleted) return res.status(404).json({ error: "User not found" });
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: "Failed to delete user by UID", details: String(err) });
  }
};

module.exports = { listUsers, getUserById, createUser, updateUser, deleteUser, getUserByUID, updateUserByUID, deleteUserByUID };


