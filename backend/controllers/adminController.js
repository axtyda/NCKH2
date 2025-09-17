const Admin = require("../models/Admin");

// Tạo admin mới
exports.createAdmin = async (req, res) => {
  try {
    const admin = new Admin(req.body);
    await admin.save();
    res.status(201).json({ success: true, data: admin });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// Lấy tất cả admin
exports.getAdmins = async (req, res) => {
  try {
    const admins = await Admin.find();
    res.json({ success: true, data: admins });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Lấy admin theo ID
exports.getAdminById = async (req, res) => {
  try {
    const admin = await Admin.findOne({ admin_id: req.params.id });
    if (!admin)
      return res
        .status(404)
        .json({ success: false, message: "Admin not found" });
    res.json({ success: true, data: admin });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Cập nhật admin
exports.updateAdmin = async (req, res) => {
  try {
    const admin = await Admin.findOneAndUpdate(
      { admin_id: req.params.id },
      req.body,
      { new: true }
    );
    if (!admin)
      return res
        .status(404)
        .json({ success: false, message: "Admin not found" });
    res.json({ success: true, data: admin });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// Xóa admin
exports.deleteAdmin = async (req, res) => {
  try {
    const admin = await Admin.findOneAndDelete({ admin_id: req.params.id });
    if (!admin)
      return res
        .status(404)
        .json({ success: false, message: "Admin not found" });
    res.json({ success: true, message: "Admin deleted successfully" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Login admin
exports.loginAdmin = async (req, res) => {
  try {
    const { email, password } = req.body;
    const admin = await Admin.findOne({ "profile.email": email });
    if (!admin)
      return res
        .status(401)
        .json({ success: false, message: "Invalid credentials" });

    const isMatch = await admin.comparePassword(password);
    if (!isMatch)
      return res
        .status(401)
        .json({ success: false, message: "Invalid credentials" });

    res.json({ success: true, message: "Login successful", data: admin });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
