const CModel = require("../models/C");

const getC = async (req, res) => {
  try {
    const items = await CModel.find().lean();
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch C", details: String(err) });
  }
};

const createC = async (req, res) => {
  try {
    const created = await CModel.create(req.body || {});
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: "Failed to create C", details: String(err) });
  }
};

module.exports = { getC, createC };


