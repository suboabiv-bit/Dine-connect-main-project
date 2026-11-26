const express = require("express");
const mongoose = require("mongoose");
const crypto = require("crypto");
const router = express.Router();

// Import models
const Restaurant = require("../models/Restaurant");
const FoodItem = require("../models/FoodItem");
const Order = require("../models/Order");
const Table = require("../models/Table");
const { ITEM_OVERRIDES } = require("../config/specialCustomization");

const MAX_ITEMS = 50;
const MAX_QUANTITY = 50;

const findRestaurant = (slug) =>
  Restaurant.findOne({ slug: String(slug || "").trim().toLowerCase() });

const cleanList = (value, maxItems, maxLength) =>
  (Array.isArray(value) ? value : [])
    .map((entry) => String(entry).trim().slice(0, maxLength))
    .filter(Boolean)
    .slice(0, maxItems);

const hashOrderingSessionToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");

const getOrderingSession = async (restaurantId, tableNumber, token) => {
  const table = await Table.findOneAndUpdate(
    { restaurantId, tableNumber },
    { $setOnInsert: { status: "Available" } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  let sessionId = String(token || "");

  if (table.status === "Available" || !table.currentSessionId) {
    sessionId = crypto.randomBytes(32).toString("hex");
    table.status = "Occupied";
    table.currentSessionId = sessionId;
    await table.save();
  } else {
    if (!sessionId || sessionId !== table.currentSessionId) {
      const error = new Error("This table session is no longer active. Refresh the table session and try again.");
      error.status = 409;
      throw error;
    }
    sessionId = table.currentSessionId;
  }

  return {
    token: sessionId,
    sessionId,
    tokenHash: hashOrderingSessionToken(sessionId),
  };
};

router.get("/default-restaurant", async (req, res) => {
  try {
    const restaurant = await findRestaurant(
      process.env.ADMIN_RESTAURANT_SLUG || "dine-connect"
    );

    if (!restaurant) {
      return res.status(404).json({
        message: "No restaurant is available for customer ordering.",
      });
    }

    return res.json({
      restaurant: {
        id: restaurant._id,
        name: restaurant.name,
        slug: restaurant.slug,
      },
    });
  } catch (error) {
    console.error("Unable to resolve default restaurant:", error);
    return res.status(500).json({
      message: "Unable to resolve a restaurant for customer ordering.",
    });
  }
});

// Get restaurant menu using slug
router.get("/restaurants/:slug/menu", async (req, res) => {
  try {
    const restaurant = await Restaurant.findOne({
      slug: req.params.slug,
    });

    if (!restaurant) {
      return res.status(404).json({
        message: "Restaurant not found.",
      });
    }

    const menu = await FoodItem.find({
      restaurantId: restaurant._id,
      available: true,
    }).sort({
      category: 1,
      name: 1,
    });

    const menuItems = menu.map((item) => ({
      _id: item._id,
      name: item.name,
      category: item.category,
      description: item.description || "",
      price: item.price,
      available: item.available,
      customizationEnabled: item.customizationEnabled !== false,
      img:
        item.image?.data && item.image?.contentType
          ? `data:${item.image.contentType};base64,${item.image.data.toString("base64")}`
          : "",
      emoji: "🍽️",
    }));

    return res.json({
      restaurant: {
        id: restaurant._id,
        name: restaurant.name,
        slug: restaurant.slug,
      },
      menu: menuItems,
    });

  } catch (error) {
    console.error("Unable to load public menu:", error);

    return res.status(500).json({
      message: "Unable to load restaurant menu.",
    });
  }
});

// Place a customer order (saved as "Order Received" until the kitchen confirms it)
router.post("/restaurants/:slug/orders", async (req, res) => {
  try {
    const restaurant = await findRestaurant(req.params.slug);

    if (!restaurant) {
      return res.status(404).json({ message: "Restaurant not found." });
    }

    const { restaurantId, tableNumber, tableId, orderingSessionToken, sessionId: requestedSessionId, items } = req.body || {};
    const table = String(tableNumber ?? "").trim();

    if (!table || table.length > 10) {
      return res.status(400).json({ message: "A valid table number is required." });
    }

    if (
      restaurantId &&
      (!mongoose.isValidObjectId(restaurantId) ||
        String(restaurantId) !== String(restaurant._id))
    ) {
      return res.status(400).json({ message: "The selected restaurant does not match this menu." });
    }

    if (tableId && String(tableId) !== table) {
      return res.status(400).json({ message: "The selected table does not match this order." });
    }

    if (!Array.isArray(items) || items.length === 0 || items.length > MAX_ITEMS) {
      return res.status(400).json({ message: "Add at least one item to your order." });
    }

    const orderingSession = await getOrderingSession(
      restaurant._id,
      table,
      requestedSessionId || orderingSessionToken
    );

    // Prices always come from the database, never from the customer's browser.
    const lines = [];
    for (const requested of items) {
      const quantity = Number(requested?.quantity);
      const itemId = String(requested?.menuItemId || requested?.itemId || "");

      if (
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > MAX_QUANTITY
      ) {
        return res.status(400).json({
          message: "Each order item needs a valid menu item and quantity.",
        });
      }

      const food = mongoose.isValidObjectId(itemId)
        ? await FoodItem.findOne({
            _id: itemId,
            restaurantId: restaurant._id,
            available: true,
          })
        : null;
      const configuredItem =
        !food && Object.hasOwn(ITEM_OVERRIDES, itemId)
          ? ITEM_OVERRIDES[itemId]
          : null;

      if (!food && !configuredItem) {
        return res.status(400).json({
          message: "One of the selected items is no longer available.",
        });
      }

      lines.push({
        name: food?.name || configuredItem.name,
        quantity,
        price: Number(food?.price ?? configuredItem.basePrice),
        menuItemId: food?._id,
        specialId: configuredItem ? itemId : "",
        addOns: [],
        removedIngredients: cleanList(requested.removedIngredients, 20, 60),
        drink: String(requested.drink || "").trim().slice(0, 60),
        specialInstructions: String(requested.specialInstructions || "").trim().slice(0, 120),
      });
    }

    const totalAmount = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);

    const lastOrder = await Order.findOne({ restaurantId: restaurant._id })
      .sort({ orderNumber: -1 })
      .select("orderNumber");

    const order = await Order.create({
      restaurantId: restaurant._id,
      orderNumber: (lastOrder?.orderNumber || 1000) + 1,
      tableNumber: table,
      tableId: table,
      sessionId: orderingSession.sessionId,
      orderingSessionTokenHash: orderingSession.tokenHash,
      items: lines,
      totalAmount,
      status: "Order Received",
    });

    return res.status(201).json({
      message: "Order placed. Waiting for the kitchen to confirm.",
      order,
      restaurantName: restaurant.name,
      restaurantId: restaurant._id,
      sessionId: orderingSession.sessionId,
      orderingSessionToken: orderingSession.token,
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    console.error("Unable to place order:", error);
    return res.status(500).json({ message: "Unable to place your order." });
  }
});

// Customer orders (only the current active table session is visible)
router.get("/restaurants/:slug/orders", async (req, res) => {
  try {
    const restaurant = await findRestaurant(req.params.slug);
    if (!restaurant) {
      return res.status(404).json({ message: "Restaurant not found." });
    }

    const tableNumber = String(req.query.tableNumber || "").trim();
    const sessionId = String(req.query.sessionId || "");
    if (!tableNumber || !sessionId) {
      return res.json({ orders: [], sessionClosed: true, serverNow: new Date() });
    }

    const table = await Table.findOne({
      restaurantId: restaurant._id,
      tableNumber,
    }).select("status currentSessionId");

    if (
      !table ||
      table.status !== "Occupied" ||
      table.currentSessionId !== sessionId
    ) {
      return res.json({ orders: [], sessionClosed: true, serverNow: new Date() });
    }

    const orders = await Order.find({
      restaurantId: restaurant._id,
      tableNumber,
      sessionId,
      sessionClosedAt: null,
      hiddenForCustomer: { $ne: true },
    }).sort({ createdAt: -1 });

    return res.json({
      orders,
      sessionClosed: false,
      restaurantName: restaurant.name,
      serverNow: new Date(),
    });
  } catch (error) {
    console.error("Unable to load table session orders:", error);
    return res.status(500).json({ message: "Unable to load table orders." });
  }
});

router.patch("/restaurants/:slug/orders/clear-served", async (req, res) => {
  try {
    const restaurant = await findRestaurant(req.params.slug);
    if (!restaurant) {
      return res.status(404).json({ message: "Restaurant not found." });
    }

    const tableNumber = String(req.body?.tableNumber || "").trim();
    const sessionId = String(req.body?.sessionId || "");
    if (!tableNumber || !sessionId) {
      return res.status(400).json({ message: "A valid table session is required." });
    }

    const table = await Table.findOne({
      restaurantId: restaurant._id,
      tableNumber,
      status: "Occupied",
      currentSessionId: sessionId,
    }).select("_id");

    if (!table) {
      return res.status(403).json({ message: "This table session is not active." });
    }

    const result = await Order.updateMany(
      {
        restaurantId: restaurant._id,
        tableNumber,
        sessionId,
        sessionClosedAt: null,
        status: { $in: ["Served", "Completed", "Cancelled"] },
        hiddenForCustomer: { $ne: true },
      },
      {
        $set: {
          hiddenForCustomer: true,
          customerClearedAt: new Date(),
        },
      }
    );

    return res.json({ hiddenCount: result.modifiedCount });
  } catch (error) {
    console.error("Unable to clear customer orders:", error);
    return res.status(500).json({ message: "Unable to clear served orders." });
  }
});

// Customer order status (the status page polls this every few seconds)
router.get("/restaurants/:slug/orders/:orderId", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.orderId)) {
      return res.status(400).json({ message: "Invalid order ID." });
    }

    const restaurant = await findRestaurant(req.params.slug);

    if (!restaurant) {
      return res.status(404).json({ message: "Restaurant not found." });
    }

    const tableNumber = String(req.query.tableNumber || "").trim();
    const sessionId = String(req.query.sessionId || "");
    const orderingSessionToken = String(req.get("x-ordering-session") || "");

    if (!tableNumber || !sessionId || !orderingSessionToken) {
      return res.status(401).json({ message: "A valid table session is required." });
    }

    const table = await Table.findOne({
      restaurantId: restaurant._id,
      tableNumber,
      status: "Occupied",
      currentSessionId: sessionId,
    }).select("_id");
    if (!table) {
      return res.status(404).json({ message: "The table session is closed." });
    }

    const order = await Order.findOne({
      _id: req.params.orderId,
      restaurantId: restaurant._id,
      tableNumber,
      sessionId,
      sessionClosedAt: null,
      hiddenForCustomer: { $ne: true },
      orderingSessionTokenHash: hashOrderingSessionToken(orderingSessionToken),
    });

    if (!order) {
      return res.status(404).json({ message: "Order not found." });
    }

    return res.json({
      order,
      restaurantName: restaurant.name,
      serverNow: new Date(),
    });
  } catch (error) {
    console.error("Unable to load order status:", error);
    return res.status(500).json({ message: "Unable to load order status." });
  }
});

module.exports = router;