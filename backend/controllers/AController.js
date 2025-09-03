const AModel = require("../models/A");

const getA = async (req, res) => {
  try {
    const items = await AModel.find().lean();
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch A", details: String(err) });
  }
};

const createA = async (req, res) => {
  try {
    const created = await AModel.create(req.body || {});
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: "Failed to create A", details: String(err) });
  }
};

module.exports = { getA, createA };


