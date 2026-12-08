const express = require("express");
const cors = require("cors");
require("dotenv").config();

const connectDB = require("./config/db");
const ensureAdminAccount = require("./config/ensureAdminAccount");
const orderRoutes = require("./routes/orderRoutes");
const authRoutes = require("./routes/authRoutes");
const ownerRoutes = require("./routes/ownerRoutes");
const publicRoutes = require("./routes/publicRoutes");
const kitchenRoutes = require("./routes/kitchenRoutes");
const managerRoutes = require("./routes/managerRoutes");
const supportRoutes = require("./routes/supportRoutes");
const adminTableBillRoutes = require("./routes/adminTableBillRoutes");
const customizationRoutes = require("./routes/customizationRoutes");
const Bill = require("./models/Bill");
const Table = require("./models/Table");

const app = express();
const normalizeOrigin = (origin) => origin.trim().replace(/\/+$/, "");
const configuredOrigins = [
  process.env.CORS_ORIGINS,
  process.env.FRONTEND_URL,
  process.env.FRONTEND_ORIGIN,
]
  .filter(Boolean)
  .join(",");
const allowedOrigins = new Set([
  "https://dineconnect-phi.vercel.app",
  "http://localhost:5173",
  "http://localhost:3000",
  ...configuredOrigins.split(","),
].map(normalizeOrigin).filter(Boolean));

const corsOptions = {
  origin(origin, callback) {
    if (!origin) {
      return callback(null, false);
    }

    const normalizedOrigin = normalizeOrigin(origin);
    const isVercelPreview = /^https:\/\/(?:[a-z0-9-]+\.)+vercel\.app$/i.test(
      normalizedOrigin
    );

    if (allowedOrigins.has(normalizedOrigin) || isVercelPreview) {
      return callback(null, normalizedOrigin);
    }

    return callback(new Error(`Origin is not allowed by CORS: ${normalizedOrigin}`));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
};

app.set("trust proxy", 1);
app.use(cors(corsOptions));
app.options(/.*/, cors(corsOptions));
app.use(express.json({ limit: "10mb" }));

app.get("/", (req, res) => {
  res.send("DineConnect Backend is Running!");
});

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/auth", authRoutes);
app.use("/api/owner", ownerRoutes);
app.use("/api/public", publicRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/kitchen", kitchenRoutes);
app.use("/api/manager", managerRoutes);
app.use("/api/support", supportRoutes);
app.use("/api/admin", adminTableBillRoutes);
app.use("/api", customizationRoutes);

app.use((req, res) => {
  res.status(404).json({ message: "Route not found." });
});

app.use((error, req, res, next) => {
  console.error("Unhandled request error:", error);

  if (res.headersSent) {
    return next(error);
  }

  return res.status(error.status || 500).json({
    message: error.status ? error.message : "Internal server error.",
  });
});

const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on 0.0.0.0:${PORT}`);
});

server.on("error", (error) => {
  console.error("HTTP server failed to start:", error);
  process.exitCode = 1;
});

const startServer = async () => {
  if (!process.env.JWT_SECRET) {
    console.error(
      "JWT_SECRET is not configured; authentication endpoints will be unavailable."
    );
  }

  await connectDB();
  await Promise.all([Bill.init(), Table.init()]);
  await ensureAdminAccount();
};

startServer().catch((error) => {
  console.error(
    "Application startup failed; the HTTP server remains available, but database-backed routes may be unavailable:",
    error
  );
});
