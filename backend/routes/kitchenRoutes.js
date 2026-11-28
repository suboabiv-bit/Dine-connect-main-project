const express = require("express");
const mongoose = require("mongoose");
const Order = require("../models/Order");
const Restaurant = require("../models/Restaurant");
const requireSession = require("../middleware/requireSession");

const router = express.Router();
const ALLOWED_ROLES = ["kitchen", "manager", "owner", "admin"];
const STATUS_TO_DATABASE = {
  received: "Confirmed",
  preparing: "Preparing",
  ready: "Ready",
  served: "Completed",
};
const DATABASE_TO_STATUS = {
  "Order Received": "received",
  "Pending Confirmation": "received",
  Pending: "received",
  Received: "received",
  Confirmed: "received",
  Preparing: "preparing",
  Ready: "ready",
  Served: "served",
  Completed: "served",
  Cancelled: "cancelled",
};
const STEPS = Object.keys(STATUS_TO_DATABASE);
const restaurantFilter = (user) => ({ restaurantId: user.restaurantId });

router.use(requireSession, (req, res, next) => {
  if (!ALLOWED_ROLES.includes(req.user.role)) {
    return res.status(403).json({ message: "Kitchen access only." });
  }
  if (!req.user.restaurantId) {
    return res.status(403).json({ message: "This account has no restaurant assigned." });
  }
  return next();
});

router.get("/orders", async (req, res) => {
  try {
    const restaurant = await Restaurant.findById(req.user.restaurantId);
    if (!restaurant) {
      return res.status(404).json({ message: "Restaurant not found for this kitchen account." });
    }

    const orders = await Order.find({
      restaurantId: restaurant._id,
      status: { $nin: ["Served", "Completed", "Cancelled"] },
    })
      .sort({ createdAt: -1 })
      .lean();
    return res.json({
      orders: orders.map((order) => ({
        ...order,
        status: DATABASE_TO_STATUS[order.status] || "received",
      })),
    });
  } catch (error) {
    console.error("Kitchen load error:", error);
    return res.status(500).json({ message: "Unable to load restaurant orders." });
  }
});

router.patch("/orders/:id/status", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid order ID." });
  }
  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
    return res.status(400).json({ message: "A JSON object is required." });
  }
  const { status, estimatedMinutes } = req.body;
  if (!STEPS.includes(status)) {
    return res.status(400).json({ message: "Invalid status." });
  }
  if (
    estimatedMinutes !== undefined &&
    (!Number.isInteger(estimatedMinutes) ||
      estimatedMinutes < 1 ||
      estimatedMinutes > 180)
  ) {
    return res.status(400).json({ message: "Estimated preparation time must be between 1 and 180 minutes." });
  }

  try {
    const order = await Order.findOne({
      _id: req.params.id,
      ...restaurantFilter(req.user),
    });
    if (!order) return res.status(404).json({ message: "Order not found." });

    const currentStatus = DATABASE_TO_STATUS[order.status];
    const isPreparationExtension = currentStatus === "preparing" && status === "preparing";
    if (!currentStatus || (!isPreparationExtension && STEPS.indexOf(status) !== STEPS.indexOf(currentStatus) + 1)) {
      return res.status(400).json({ message: "Orders can only move to the next step." });
    }

    const now = new Date();
    order.status = STATUS_TO_DATABASE[status];
    if (status === "preparing") {
      if (isPreparationExtension) {
        const previousReadyAt = order.estimatedReadyAt
          ? new Date(order.estimatedReadyAt).getTime()
          : now.getTime();
        const estimatedReadyAt = Math.min(
          Math.max(previousReadyAt, now.getTime()) + 5 * 60_000,
          now.getTime() + 180 * 60_000
        );
        order.estimatedReadyAt = new Date(estimatedReadyAt);
        order.estimatedMinutes = Math.max(1, Math.ceil((estimatedReadyAt - now.getTime()) / 60_000));
      } else {
        const minutes = estimatedMinutes ?? 15;
        order.estimatedMinutes = minutes;
        order.confirmedAt = order.confirmedAt || now;
        order.estimatedReadyAt = new Date(now.getTime() + minutes * 60_000);
      }
    }
    if (status === "ready") {
      order.readyAt = now;
    }
    if (status === "served") {
      order.servedAt = order.servedAt || now;
    }
    await order.save();
    return res.json({
      order: { ...order.toObject(), status },
      serverNow: now,
    });
  } catch (error) {
    if (error.name === "ValidationError" || error.name === "CastError") {
      return res.status(400).json({ message: "Invalid order update." });
    }
    console.error("Kitchen update error:", error);
    return res.status(500).json({ message: "Unable to update order status." });
  }
});

module.exports = router;
