const mongoose = require("mongoose");

async function connectDB(mongoUri) {
  try {
    if (!mongoUri) throw new Error("MONGO_URI is required");

    mongoose.set("strictQuery", true);

    await mongoose.connect(mongoUri);

    console.log("✅ MongoDB connected successfully");
  } catch (err) {
    console.error("❌ MongoDB connection failed:");
    console.error(err.message);
    process.exit(1);
  }
}

module.exports = { connectDB };