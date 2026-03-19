const mongoose = require("mongoose");
const bcrypt = require("bcrypt");

const { Schema } = mongoose;

const ProfileSchema = new Schema(
  {
    full_name: { type: String, trim: true },
    phone: { type: Number },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, "Invalid email format"],
      unique: true,
      sparse: true
    },
    address: { type: String, trim: true },
    sex: { type: String, enum: ["male", "female" ] },
    date_of_birth: { type: Date }
  },
  { _id: false }
);

const MembershipPlanSchema = new Schema(
  {
    status: { type: String, enum: ["yes", "no"], default: "no" },
    // Reference to Membership model
    plan: { type: Schema.Types.ObjectId, ref: "Membership" },
    start_date: { type: Date },
    end_date: { type: Date },
    // Optional auto-renew configuration for this membership
    auto_renew_enabled: { type: Boolean, default: false },
    wallet_payment_method: {
      type: Schema.Types.ObjectId,
      ref: "WalletPaymentMethod",
    },
  },
  { _id: false }
);

/** v1: notification toggles and theme preference. */
const PreferencesSchema = new Schema(
  {
    theme: { type: String, enum: ["light", "dark", "system"], default: "system" },
    notify_session_start: { type: Boolean, default: true },
    notify_session_end: { type: Boolean, default: true },
    notify_membership_expiry: { type: Boolean, default: true },
  },
  { _id: false }
);

const UserSchema = new Schema(
  {
    // Example: UIDabc123 (auto-generated if missing)
    user_id: { type: String, unique: true, index: true },

    profile: { type: ProfileSchema, default: {} },

    membership_plan: { type: MembershipPlanSchema, default: { status: "no" } },

    // Top-level username mirrors phone (stored as string for flexibility)
    user_name: { type: String, unique: true, sparse: true, trim: true },

    // Encrypted hash
    password: { type: String, required: true },

    guest_type: { type: String, trim: true },
    // Personal RFID cards for members only
    rfid_cards: { type: [String], default: [], index: true },

    preferences: { type: PreferencesSchema, default: () => ({}) },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" }
  }
);

// Generate user_id like "UID" + compact unique suffix if not provided
UserSchema.pre("save", function (next) {
  if (!this.user_id) {
    const suffix = this._id ? this._id.toString().slice(-8) : new mongoose.Types.ObjectId().toString().slice(-8);
    this.user_id = `UID${suffix}`;
  }

  // Default user_name to profile.phone (stringified) if missing
  if (!this.user_name && this.profile && this.profile.phone != null) {
    this.user_name = String(this.profile.phone);
  }
  next();
});

// Hash password when created/updated
UserSchema.pre("save", async function (next) {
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
UserSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model("User", UserSchema);


