
const mongoose = require("mongoose");

const Restaurant = require("../models/Restaurant");
const FoodItem = require("../models/FoodItem");
const { parseImageInput, serializeFoodItem } = require("../utils/foodImage");
const Order = require("../models/Order");
const Bill = require("../models/Bill");
const Table = require("../models/Table");

// Get the restaurant managed by the admin
async function getAdminRestaurant(req) {
  if (!req.user?.restaurantId) return null;
  return Restaurant.findById(req.user.restaurantId);
}

function sendError(res, error) {
  console.error("Admin Controller Error:", error);

  return res.status(error.status || 500).json({
    message: error.message || "Internal server error.",
  });
}

async function releaseTableSession(restaurantId, tableNumber, now) {
  const table = await Table.findOne({ restaurantId, tableNumber });
  if (!table) return;

  if (table.currentSessionId) {
    await Order.updateMany(
      {
        restaurantId,
        tableNumber,
        sessionId: table.currentSessionId,
        sessionClosedAt: null,
      },
      { $set: { sessionClosedAt: now } }
    );
  }

  table.status = "Available";
  table.currentSessionId = null;
  table.pendingOrderId = null;
  table.activeBillId = null;
  await table.save();
}

// ===============================
// ORDERS
// ===============================

// GET all orders
exports.getOrders = async (req, res) => {
  try {
    const restaurant = await getAdminRestaurant(req);

    if (!restaurant) {
      return res.status(404).json({
        message: "Restaurant not found.",
      });
    }

    const orders = await Order.find({
      restaurantId: restaurant._id,
      status: { $nin: ["Served", "Completed", "Cancelled"] },
    })
      .populate("billId")
      .sort({ createdAt: -1 });

    return res.status(200).json(orders);
  } catch (error) {
    return sendError(res, error);
  }
};

// CONFIRM an order
exports.confirmOrder = async (req, res) => {
  try {
    const restaurant = await getAdminRestaurant(req);

    if (!restaurant) {
      return res.status(404).json({
        message: "Restaurant not found.",
      });
    }

    const order = await Order.findOne({
      _id: req.params.orderId,
      restaurantId: restaurant._id,
    });

    if (!order) {
      return res.status(404).json({
        message: "Order not found.",
      });
    }

    if (!["Pending Confirmation", "Order Received", "Pending"].includes(order.status)) {
      return res.status(400).json({
        message: "This order cannot be confirmed.",
      });
    }

    order.status = "Confirmed";
    order.confirmedAt = order.confirmedAt || new Date();
    await order.save();

    return res.status(200).json({
      message: "Order confirmed successfully.",
      order,
    });
  } catch (error) {
    return sendError(res, error);
  }
};

// UPDATE order status
exports.updateOrderStatus = async (req, res) => {
  try {
    const restaurant = await getAdminRestaurant(req);

    if (!restaurant) {
      return res.status(404).json({
        message: "Restaurant not found.",
      });
    }

    const allowedStatuses = [
      "Pending Confirmation",
      "Confirmed",
      "Pending",
      "Preparing",
      "Ready",
      "Served",
      "Completed",
      "Cancelled",
      "Received",
    ];

    const { status, estimatedMinutes } = req.body;

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        message: "Invalid order status.",
      });
    }

    if (
      estimatedMinutes !== undefined &&
      (!Number.isInteger(estimatedMinutes) ||
        estimatedMinutes < 1 ||
        estimatedMinutes > 180)
    ) {
      return res.status(400).json({
        message: "Estimated preparation time must be between 1 and 180 minutes.",
      });
    }

    const order = await Order.findOne({
      _id: req.params.orderId,
      restaurantId: restaurant._id,
    });

    if (!order) {
      return res.status(404).json({
        message: "Order not found.",
      });
    }

    const now = new Date();
    order.status = status;

    if (status === "Confirmed") {
      order.confirmedAt = order.confirmedAt || now;
    }

    if (status === "Preparing") {
      const minutes = estimatedMinutes ?? 15;
      order.estimatedMinutes = minutes;
      order.confirmedAt = order.confirmedAt || now;
      order.estimatedReadyAt = new Date(now.getTime() + minutes * 60_000);
    }

    if (status === "Ready") {
      order.readyAt = now;
    }

    if (status === "Served" || status === "Completed") {
      order.servedAt = order.servedAt || now;
    }

    if (status === "Cancelled") {
      order.cancelledAt = order.cancelledAt || now;
    }

    await order.save();

    return res.status(200).json({
      message: "Order status updated successfully.",
      order,
      serverNow: now,
    });
  } catch (error) {
    return sendError(res, error);
  }
};

// ===============================
// TABLES
// ===============================

// GET table information
exports.getTables = async (req, res) => {
  try {
    const restaurant = await getAdminRestaurant(req);

    if (!restaurant) {
      return res.status(404).json({
        message: "Restaurant not found.",
      });
    }

    const activeOrders = await Order.find({
      restaurantId: restaurant._id,
      status: {
        $nin: ["Served", "Completed", "Cancelled"],
      },
    }).sort({ createdAt: -1 });

    const openBills = await Bill.find({
      restaurantId: restaurant._id,
      billStatus: "Open",
    });

    const tableMap = {};

    activeOrders.forEach((order) => {
      const tableNumber = order.tableNumber;

      if (!tableMap[tableNumber]) {
        tableMap[tableNumber] = {
          tableNumber,
          orders: [],
          totalAmount: 0,
        };
      }

      tableMap[tableNumber].orders.push(order);
      tableMap[tableNumber].totalAmount += order.totalAmount || 0;
    });

    const tables = Object.values(tableMap).map((table) => {
      const bill = openBills.find(
        (item) => item.tableNumber === table.tableNumber
      );

      return {
        ...table,
        billId: bill?._id || null,
        billStatus: bill?.billStatus || "No Open Bill",
        paymentStatus: bill?.paymentStatus || "Pending",
      };
    });

    return res.status(200).json(tables);
  } catch (error) {
    return sendError(res, error);
  }
};

// ===============================
// BILLS
// ===============================

// GET one bill
exports.getBill = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.billId)) {
      return res.status(400).json({
        message: "Invalid bill ID.",
      });
    }

    const restaurant = await getAdminRestaurant(req);

    if (!restaurant) {
      return res.status(404).json({
        message: "Restaurant not found.",
      });
    }

    const bill = await Bill.findOne({
      _id: req.params.billId,
      restaurantId: restaurant._id,
    })
      .populate("orders")
      .populate("pendingOrders");

    if (!bill) {
      return res.status(404).json({
        message: "Bill not found.",
      });
    }

    return res.status(200).json(bill);
  } catch (error) {
    return sendError(res, error);
  }
};

// RECORD payment
exports.recordPayment = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.billId)) {
      return res.status(400).json({
        message: "Invalid bill ID.",
      });
    }

    const restaurant = await getAdminRestaurant(req);

    if (!restaurant) {
      return res.status(404).json({
        message: "Restaurant not found.",
      });
    }

    const bill = await Bill.findOne({
      _id: req.params.billId,
      restaurantId: restaurant._id,
    });

    if (!bill) {
      return res.status(404).json({
        message: "Bill not found.",
      });
    }

    if (bill.billStatus === "Closed") {
      return res.status(400).json({
        message: "This bill is already closed.",
      });
    }

    if (bill.paymentStatus === "Paid") {
      return res.status(400).json({
        message: "Payment has already been recorded.",
      });
    }

    const table = await Table.findOne({
      restaurantId: restaurant._id,
      tableNumber: bill.tableNumber,
    }).select("currentSessionId");
    const activeSessionFilter = table?.currentSessionId
      ? { sessionId: table.currentSessionId }
      : { billId: bill._id };
    const pendingOrder = await Order.findOne({
      restaurantId: restaurant._id,
      tableNumber: bill.tableNumber,
      ...activeSessionFilter,
      status: { $nin: ["Served", "Completed", "Cancelled"] },
    }).select("_id");

    if (pendingOrder) {
      return res.status(400).json({
        message: "Some orders are still pending.",
      });
    }

    const paymentAmount = Number(
      req.body.paymentAmount ?? req.body.amount
    );

    if (
      !Number.isFinite(paymentAmount) ||
      paymentAmount < bill.totalAmount
    ) {
      return res.status(400).json({
        message: "Payment amount must be at least the bill total.",
        totalAmount: bill.totalAmount,
      });
    }

    bill.paymentAmount = paymentAmount;
    bill.paymentStatus = "Paid";
    bill.paidAt = new Date();

    if (req.user?._id) {
      bill.paidBy = req.user._id;
    }

    await bill.save();
    await releaseTableSession(
      restaurant._id,
      bill.tableNumber,
      bill.paidAt
    );

    return res.status(200).json({
      message: "Payment recorded successfully.",
      bill,
    });
  } catch (error) {
    return sendError(res, error);
  }
};

// CLOSE bill
exports.closeBill = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.billId)) {
      return res.status(400).json({
        message: "Invalid bill ID.",
      });
    }

    const restaurant = await getAdminRestaurant(req);

    if (!restaurant) {
      return res.status(404).json({
        message: "Restaurant not found.",
      });
    }

    const bill = await Bill.findOne({
      _id: req.params.billId,
      restaurantId: restaurant._id,
    });

    if (!bill) {
      return res.status(404).json({
        message: "Bill not found.",
      });
    }

    if (bill.billStatus === "Closed") {
      return res.status(400).json({
        message: "Bill is already closed.",
      });
    }

    if (bill.paymentStatus !== "Paid") {
      return res.status(400).json({
        message: "Please complete payment before closing the bill.",
      });
    }

    const activeTable = await Table.findOne({
      restaurantId: restaurant._id,
      tableNumber: bill.tableNumber,
    }).select("currentSessionId");
    const pendingOrder = await Order.findOne({
      restaurantId: restaurant._id,
      tableNumber: bill.tableNumber,
      status: { $nin: ["Served", "Completed", "Cancelled"] },
      $or: [
        { billId: bill._id },
        ...(activeTable?.currentSessionId
          ? [{ sessionId: activeTable.currentSessionId }]
          : []),
      ],
    }).select("_id");

    if (pendingOrder) {
      return res.status(400).json({
        message: "Some orders are still pending.",
      });
    }

    bill.billStatus = "Closed";
    bill.closedAt = new Date();

    if (req.user?._id) {
      bill.closedBy = req.user._id;
    }

    await bill.save();
    await releaseTableSession(
      restaurant._id,
      bill.tableNumber,
      bill.closedAt
    );

    await Order.updateMany(
      {
        restaurantId: restaurant._id,
        billId: bill._id,
        status: { $ne: "Cancelled" },
      },
      {
        $set: {
          status: "Completed",
          servedAt: bill.closedAt,
          sessionClosedAt: bill.closedAt,
        },
      }
    );

    return res.status(200).json({
      message: "Bill closed successfully.",
      bill,
    });
  } catch (error) {
    return sendError(res, error);
  }
};

// ===============================
// MENU ITEMS
// ===============================
// GET menu items
exports.getMenuItems = async (req, res) => {
  try {
    const restaurant = await getAdminRestaurant(req);

    if (!restaurant) {
      return res.status(404).json({
        message: "Restaurant not found.",
      });
    }

    const items = await FoodItem.find({
      restaurantId: restaurant._id,
    }).sort({ createdAt: 1 });

    return res.status(200).json(items.map(serializeFoodItem));
  } catch (error) {
    return sendError(res, error);
  }
};

// CREATE menu item
exports.createMenuItem = async (req, res) => {
  try {
    const restaurant = await getAdminRestaurant(req);

    if (!restaurant) {
      return res.status(404).json({
        message: "Restaurant not found.",
      });
    }

    const {
      name,
      category,
      description,
      image,
      price,
      available,
      customizationEnabled,
    } =
      req.body;

    if (
      !name ||
      price === undefined ||
      !Number.isFinite(Number(price)) ||
      Number(price) < 0
    ) {
      return res.status(400).json({
        message: "Food name and a valid price are required.",
      });
    }

    const document = {
      restaurantId: restaurant._id,
      name,
      category,
      description,
      price: Number(price),
      available: available !== undefined ? available : true,
      customizationEnabled:
        customizationEnabled !== undefined ? customizationEnabled : true,
    };

    if (
      typeof document.customizationEnabled !== "boolean"
    ) {
      return res.status(400).json({
        message: "Customization setting must be a boolean.",
      });
    }

    if (image) document.image = parseImageInput(image);

    const item = await FoodItem.create(document);

    return res.status(201).json({
      message: "Menu item created successfully.",
      item: serializeFoodItem(item),
    });
  } catch (error) {
    return sendError(res, error);
  }
};

// UPDATE menu item
exports.updateMenuItem = async (req, res) => {
  try {
    const restaurant = await getAdminRestaurant(req);

    if (!restaurant) {
      return res.status(404).json({
        message: "Restaurant not found.",
      });
    }

    if (
      req.body.price !== undefined &&
      (!Number.isFinite(Number(req.body.price)) ||
        Number(req.body.price) < 0)
    ) {
      return res.status(400).json({
        message: "Invalid price.",
      });
    }

    const updates = {};
    ["name", "category", "description", "available"].forEach((field) => {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    });
    if (req.body.customizationEnabled !== undefined) {
      if (typeof req.body.customizationEnabled !== "boolean") {
        return res.status(400).json({
          message: "Customization setting must be a boolean.",
        });
      }
      updates.customizationEnabled = req.body.customizationEnabled;
    }
    if (req.body.price !== undefined) updates.price = Number(req.body.price);

    // image: omit = keep, "" = remove, data URL = replace
    if (req.body.image !== undefined) {
      updates.image = parseImageInput(req.body.image);
    }

    const item = await FoodItem.findOneAndUpdate(
      {
        _id: req.params.itemId,
        restaurantId: restaurant._id,
      },
      updates,
      {
        new: true,
        runValidators: true,
      }
    );

    if (!item) {
      return res.status(404).json({
        message: "Menu item not found.",
      });
    }

    return res.status(200).json({
      message: "Menu item updated successfully.",
      item: serializeFoodItem(item),
    });
  } catch (error) {
    return sendError(res, error);
  }
};

// DELETE menu item
exports.deleteMenuItem = async (req, res) => {
  try {
    const restaurant = await getAdminRestaurant(req);

    if (!restaurant) {
      return res.status(404).json({
        message: "Restaurant not found.",
      });
    }

    const item = await FoodItem.findOneAndDelete({
      _id: req.params.itemId,
      restaurantId: restaurant._id,
    });

    if (!item) {
      return res.status(404).json({
        message: "Menu item not found.",
      });
    }

    return res.status(200).json({
      message: "Menu item deleted successfully.",
    });
  } catch (error) {
    return sendError(res, error);
  }
};