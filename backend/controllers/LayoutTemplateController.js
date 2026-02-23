const LayoutTemplate = require("../models/LayoutTemplate");

const getAll = async (req, res) => {
  try {
    const templates = await LayoutTemplate.find({}).sort({ createdAt: -1 });
    return res.status(200).json({ message: "Templates retrieved", data: templates });
  } catch (error) {
    console.error("Get templates error:", error);
    return res.status(500).json({ message: "Error retrieving templates", error: error.message });
  }
};

const getById = async (req, res) => {
  try {
    const { template_id } = req.params;
    const template = await LayoutTemplate.findOne({ template_id });
    if (!template) return res.status(404).json({ message: "Template not found" });
    return res.status(200).json({ message: "Template retrieved", data: template });
  } catch (error) {
    console.error("Get template error:", error);
    return res.status(500).json({ message: "Error retrieving template", error: error.message });
  }
};

const create = async (req, res) => {
  try {
    const body = req.body || {};
    const template = new LayoutTemplate({
      template_id: body.template_id || `TPL${Date.now().toString(36)}`,
      layout_type: body.layout_type || "grid",
      dimensions: body.dimensions || { rows: 10, cols: 20 },
      slot_pattern: body.slot_pattern || [],
    });
    const saved = await template.save();
    return res.status(201).json({ message: "Template created", data: saved });
  } catch (error) {
    console.error("Create template error:", error);
    return res.status(500).json({ message: "Error creating template", error: error.message });
  }
};

module.exports = { getAll, getById, create };
