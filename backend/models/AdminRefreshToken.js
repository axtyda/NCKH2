const mongoose = require("mongoose");

const { Schema } = mongoose;

const AdminRefreshTokenSchema = new Schema(
  {
    admin_id: {
      type: String,
      required: true,
      index: true,
    },
    token_hash: {
      type: String,
      required: true,
      unique: true,
    },
    expires_at: {
      type: Date,
      required: true,
      index: true,
    },
    created_at: {
      type: Date,
      default: Date.now,
    },
    revoked_at: {
      type: Date,
    },
  },
  {
    collection: "admin_refresh_tokens",
  }
);

// Automatically purge expired refresh tokens
AdminRefreshTokenSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("AdminRefreshToken", AdminRefreshTokenSchema);
