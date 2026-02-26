const mongoose = require("mongoose");

function getMongoUri() {
  const baseUri = process.env.MONGODB_URI || "mongodb://localhost:27017/NCKH";

  if (process.env.NODE_ENV === "test") {
    if (process.env.MONGODB_URI_TEST) {
      return process.env.MONGODB_URI_TEST;
    }

    // Derive a test DB name by appending "_test" to the database segment
    return baseUri.replace(/([^/]+)$/, "$1_test");
  }

  return baseUri;
}

const connectDB = async () => {
  try {
    const mongoUri = getMongoUri();
    await mongoose.connect(mongoUri);
    console.log("Connected to DB");
  } catch (err) {
    console.error("Failed to connect to MongoDB:", err);
    process.exit(1);
  }
};

module.exports = connectDB;