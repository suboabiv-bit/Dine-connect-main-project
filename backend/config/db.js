const mongoose = require("mongoose");

const connectDB = async () => {
  if (!process.env.MONGO_URI) {
    const error = new Error("MONGO_URI is not configured.");
    console.error("MongoDB connection failed:", error.message);
    throw error;
  }

  try {
    await mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 10000,
    });

    console.log("MongoDB connected successfully!");
  } catch (err) {
    const redactCredentials = (value) =>
      String(value).replace(
        /(mongodb(?:\+srv)?:\/\/)[^@\s]+@/gi,
        "$1[REDACTED]@"
      );
    const reason = err.reason?.servers
      ? Array.from(err.reason.servers.values(), (server) => ({
          address: server.address,
          error: server.error
            ? redactCredentials(server.error.message)
            : undefined,
        }))
      : redactCredentials(err.reason?.message || String(err.reason || "Unavailable"));

    console.error("MongoDB connection failed:", {
      name: err.name,
      message: redactCredentials(err.message || "Unknown MongoDB connection error"),
      reason,
    });
    throw new Error(
      redactCredentials(err.message || "Unknown MongoDB connection error")
    );
  }
};

module.exports = connectDB;
