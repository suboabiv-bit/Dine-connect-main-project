
const jwt = require("jsonwebtoken");
const User = require("../models/User");

const getCookie = (header, name) => {
  const entry = (header || "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));

  return entry
    ? decodeURIComponent(entry.slice(name.length + 1))
    : "";
};

const requireStaffAdmin = async (req, res, next) => {
  const token = getCookie(
    req.headers.cookie,
    "dineconnect_session"
  );

  if (!token) {
    return res.status(401).json({
      message: "Please sign in to continue.",
    });
  }

  try {
    if (!process.env.JWT_SECRET) {
      return res.status(503).json({
        message: "Authentication is not configured.",
      });
    }

    const payload = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    if (payload.role !== "admin") {
      return res.status(403).json({
        message: "Admin access is required.",
      });
    }

    const user = await User.findById(payload.sub);

    if (!user || user.role !== "admin") {
      return res.status(401).json({
        message: "Admin account not found.",
      });
    }

    if (!user.restaurantId) {
      return res.status(403).json({
        message: "No restaurant is assigned to this admin account.",
      });
    }

    req.user = user;
    req.admin = user;
    req.owner = user;
    req.restaurantId = user.restaurantId || null;

    return next();
  } catch (error) {
    console.error("Staff admin authentication error:", error);

    return res.status(401).json({
      message: "Session expired. Please sign in again.",
    });
  }
};

module.exports = requireStaffAdmin;
