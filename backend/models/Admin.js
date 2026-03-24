const mongoose = require("mongoose");
const bcrypt = require("bcrypt");

const { Schema } = mongoose;

const ProfileSchema = new Schema(
  {
    full_name: { type: String, trim: true, required: true },
    phone: { type: Number, required: true },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      required: true,
      match: [/^\S+@\S+\.\S+$/, "Invalid email format"],
      unique: true,
      sparse: true,
    },
    address: { type: String, trim: true, required: true },
    sex: { type: String, enum: ["male", "female"], required: true },
    date_of_birth: { type: Date, required: true },
  },
  { _id: false }
);

const AdminSchema = new Schema(
  {
    admin_id: { type: String, unique: true, index: true },
    profile: { type: ProfileSchema, default: {}, required: true },
    user_name: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      required: true,
    },
    preferences: {
      theme: {
        type: String,
        enum: ["light", "dark", "system"],
        default: "system",
      },
    },
    password: { type: String, required: true },
    super_admin: { type: Boolean, default: false },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
  }
);

// Generate admin_id like "ADM" + compact unique suffix if not provided
AdminSchema.pre("save", function (next) {
  if (!this.admin_id) {
    const suffix = this._id
      ? this._id.toString().slice(-8)
      : new mongoose.Types.ObjectId().toString().slice(-8);
    this.admin_id = `ADM${suffix}`;
  }

  // Default user_name to profile.phone (stringified) if missing
  if (!this.user_name && this.profile && this.profile.phone != null) {
    this.user_name = String(this.profile.phone);
  }
  next();
});

// Hash password when created/updated
AdminSchema.pre("save", async function (next) {
  try {
    if (!this.isModified("password")) return next();
    const saltRounds = 10;
    const salt = await bcrypt.genSalt(saltRounds);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (err) {
    next(err);
  }
});

// Helper to compare a plaintext password with the stored hash
AdminSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model("Admin", AdminSchema);
