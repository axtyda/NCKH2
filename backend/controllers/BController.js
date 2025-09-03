const BModel = require("../models/B");

const getB = async (req, res) => {
  try {
    const items = await BModel.find().lean();
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch B", details: String(err) });
  }
};

const createB = async (req, res) => {
  try {
    const created = await BModel.create(req.body || {});
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: "Failed to create B", details: String(err) });
  }
};

module.exports = { getB, createB };


