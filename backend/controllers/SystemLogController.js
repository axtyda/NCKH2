const SystemLog = require('../models/SystemLog');
const { parseLimit, parsePage } = require('../lib/pagination');

exports.createSystemLog = async (req, res) => {
  try {
    const { admin_id, ip, action } = req.body || {};
    if (!action || typeof action !== 'object') {
      return res.status(400).json({ message: "Invalid request: action required" });
    }
    const { type, target, oldValue, newValue } = action;

    const log = await SystemLog.create({
      admin_id,
      ip,
      action: {
        type,
        target,
        oldValue,
        newValue
      }
    });

    res.status(201).json(log);
  } catch (error) {
    console.error('createSystemLog error:', error);
    res.status(400).json({ message: "Error creating system log" });
  }
};


exports.getAllSystemLogs = async (req, res) => {
  try {
    const { page = 1, limit = 50 } = req.query || {};
    const pageNum = parsePage(page, 1);
    const { limit: limitNum } = parseLimit(limit, 50);
    const skip = (pageNum - 1) * limitNum;

    const [logs, total] = await Promise.all([
      SystemLog.find().sort({ createdAt: -1 }).skip(skip).limit(limitNum),
      SystemLog.countDocuments()
    ]);

    res.json({
      data: logs,
      pagination: {
        current_page: pageNum,
        total_pages: limitNum > 0 ? Math.ceil(total / limitNum) : 0,
        total_items: total,
        items_per_page: limitNum
      }
    });
  } catch (error) {
    console.error('getAllSystemLogs error:', error);
    res.status(500).json({ message: "Error fetching logs" });
  }
};

exports.getSystemLogById = async (req, res) => {
  try {
    const _id = req.params.id || (req.body && req.body._id);

    if (!_id)
      return res.status(400).json({ message: "Log ID required (path or body)" });

    const log = await SystemLog.findById(_id);

    if (!log) return res.status(404).json({ message: "Log not found" });

    res.json(log);
  } catch (error) {
    console.error('getSystemLogById error:', error);
    res.status(500).json({ message: "Error fetching log" });
  }
};

exports.updateSystemLog = async (req, res) => {
  try {
    const { _id } = req.body;
    const log = await SystemLog.findById(_id);

    if (!log) {
      return res.status(404).json({ message: "Log not found" });
    }

    // Merge dữ liệu mới vào
    log.admin_id = req.body.admin_id || log.admin_id;
    log.ip = req.body.ip || log.ip;

    if (req.body.action) {
      log.action.type = req.body.action.type || log.action.type;
      log.action.target = req.body.action.target || log.action.target;
      log.action.oldValue = req.body.action.oldValue || log.action.oldValue;
      log.action.newValue = req.body.action.newValue || log.action.newValue;
    }

    await log.save();
    res.json(log);
  } catch (error) {
    console.error('updateSystemLog error:', error);
    res.status(400).json({ message: "Error updating system log" });
  }
};


exports.deleteSystemLog = async (req, res) => {
  try {
    const {_id} = req.body;
    const deletedLog = await SystemLog.findByIdAndDelete(_id);

    if (!deletedLog) return res.status(404).json({ message: "Log not found" });

    console.log('Deleted log:', deletedLog);

    res.json({ message: "Log deleted successfully" });
  } catch (error) {
    console.error('deleteSystemLog error:', error);
    res.status(500).json({ message: "Error deleting log" });
  }
};