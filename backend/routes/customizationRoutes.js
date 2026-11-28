const express = require("express");
const mongoose = require("mongoose");
const crypto = require("crypto");
const FoodItem = require("../models/FoodItem");
const Order = require("../models/Order");
const Restaurant = require("../models/Restaurant");
const Table = require("../models/Table");
const {
  ITEM_OVERRIDES,
  getCustomizationOptions,
} = require("../config/specialCustomization");

const router = express.Router();
const MAX_QUANTITY = 50;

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

const findRestaurant = (slug) =>
  Restaurant.findOne({ slug: String(slug || "").trim().toLowerCase() });

const resolveItem = async (itemId, restaurantSlug) => {
  const override = Object.hasOwn(ITEM_OVERRIDES, String(itemId))
    ? ITEM_OVERRIDES[String(itemId)]
    : null;
  let item = null;

  if (mongoose.isValidObjectId(itemId)) {
    item = await FoodItem.findById(itemId);
  }

  if (item) {
    if (item.customizationEnabled === false) {
      return { disabled: true };
    }

    const restaurant = await Restaurant.findById(item.restaurantId);
    if (!restaurant) return null;

    if (
      restaurantSlug &&
      restaurant.slug !== String(restaurantSlug).trim().toLowerCase()
    ) {
      return { invalidRestaurant: true };
    }

    const definition = getCustomizationOptions(item.category, itemId);

    return {
      itemId: String(item._id),
      name: item.name,
      category: item.category,
      basePrice: item.price,
      restaurant,
      options: definition.options,
    };
  }

  if (!override) return null;
  if (override.customizationEnabled === false) return { disabled: true };

  const restaurant = await findRestaurant(
    restaurantSlug || process.env.ADMIN_RESTAURANT_SLUG || "dine-connect"
  );
  if (!restaurant) return { restaurantMissing: true };

  const definition = getCustomizationOptions(override.category, itemId);

  return {
    itemId: String(itemId),
    name: override.name,
    category: override.category,
    basePrice: override.basePrice,
    restaurant,
    options: definition.options,
  };
};

router.get("/items/:id/customization-options", async (req, res) => {
  try {
    const item = await resolveItem(req.params.id, req.query.restaurantSlug);

    if (!item) {
      return res.status(404).json({ message: "Menu item not found." });
    }
    if (item.disabled) {
      return res.status(403).json({
        message: "Customization is disabled for this item.",
        customizationEnabled: false,
      });
    }
    if (item.invalidRestaurant) {
      return res.status(400).json({ message: "Menu item belongs to another restaurant." });
    }
    if (item.restaurantMissing) {
      return res.status(404).json({ message: "Restaurant not found." });
    }

    return res.json({
      options: {
        itemId: item.itemId,
        name: item.name,
        category: item.category,
        basePrice: item.basePrice,
        customizationEnabled: true,
        options: item.options,
      },
    });
  } catch (error) {
    console.error("Unable to load item customization options:", error);
    return res.status(500).json({
      message: "Unable to load customization options.",
    });
  }
});

router.post("/customized-orders", async (req, res) => {
  try {
    const {
      itemId,
      selectedOptions,
      tableNumber,
      restaurantSlug,
      restaurantId,
      orderingSessionToken,
      sessionId: requestedSessionId,
    } = req.body || {};
    const item = await resolveItem(itemId, restaurantSlug);

    if (!item) {
      return res.status(404).json({ message: "Menu item not found." });
    }
    if (item.disabled) {
      return res.status(403).json({ message: "Customization is disabled for this item." });
    }
    if (item.invalidRestaurant) {
      return res.status(400).json({ message: "Menu item belongs to another restaurant." });
    }
    if (item.restaurantMissing) {
      return res.status(404).json({ message: "Restaurant not found." });
    }
    if (
      restaurantId &&
      (!mongoose.isValidObjectId(restaurantId) ||
        String(restaurantId) !== String(item.restaurant._id))
    ) {
      return res.status(400).json({ message: "The selected restaurant does not match this item." });
    }

    const table = String(tableNumber ?? "").trim();
    if (!table || table.length > 10) {
      return res.status(400).json({ message: "A valid table number is required." });
    }
    const orderingSession = await getOrderingSession(
      item.restaurant._id,
      table,
      requestedSessionId || orderingSessionToken
    );
    if (!selectedOptions || typeof selectedOptions !== "object" || Array.isArray(selectedOptions)) {
      return res.status(400).json({ message: "Choose valid customization options." });
    }

    const availableOptions = item.options.filter((option) => option.available !== false);
    const knownOptionIds = new Set(availableOptions.map((option) => option.id));
    if (Object.keys(selectedOptions).some((optionId) => !knownOptionIds.has(optionId))) {
      return res.status(400).json({ message: "Unknown customization option." });
    }

    const isVegetarian = selectedOptions.vegetarian === "yes";
    const snapshots = [];
    let adjustment = 0;
    let quantity = 1;

    for (const option of availableOptions) {
      const selectedValue = selectedOptions[option.id];

      if (selectedValue === undefined) {
        if (option.required) {
          return res.status(400).json({ message: `${option.label} is required.` });
        }
        continue;
      }

      if (option.type === "quantity") {
        const value = Number(selectedValue);
        if (!Number.isInteger(value) || value < (option.minimum || 1) || value > (option.maximum || MAX_QUANTITY)) {
          return res.status(400).json({ message: `Choose a valid ${option.label.toLowerCase()}.` });
        }
        quantity = value;
        snapshots.push({
          optionId: option.id,
          label: option.label,
          type: option.type,
          value,
          values: [],
          price: 0,
        });
        continue;
      }

      if (option.type === "text") {
        if (
          typeof selectedValue !== "string" ||
          selectedValue.length > (option.maxLength || 300) ||
          (option.required && !selectedValue.trim())
        ) {
          return res.status(400).json({ message: `Enter a valid ${option.label.toLowerCase()}.` });
        }
        snapshots.push({
          optionId: option.id,
          label: option.label,
          type: option.type,
          value: selectedValue.trim(),
          values: [],
          price: 0,
        });
        continue;
      }

      const isMulti = option.type === "multi";
      const selectedIds = isMulti
        ? selectedValue
        : [selectedValue];

      if (
        (isMulti && (!Array.isArray(selectedValue) || new Set(selectedValue).size !== selectedValue.length)) ||
        (!isMulti && (typeof selectedValue !== "string" || !selectedValue)) ||
        (option.required && (!selectedIds.length || selectedIds.some((value) => !value)))
      ) {
        return res.status(400).json({ message: `Choose a valid ${option.label.toLowerCase()}.` });
      }

      const choices = selectedIds.map((selectedId) =>
        option.choices?.find(
          (choice) =>
            choice.id === selectedId &&
            choice.available !== false &&
            !(isVegetarian && choice.vegetarian === false)
        )
      );
      if (choices.some((choice) => !choice)) {
        return res.status(400).json({ message: `Invalid selection for ${option.label.toLowerCase()}.` });
      }

      const optionPrice = choices.reduce(
        (sum, choice) => sum + Number(choice.price || 0),
        choices.length ? Number(option.price || 0) : 0
      );
      adjustment += optionPrice;
      snapshots.push({
        optionId: option.id,
        label: option.label,
        type: option.type,
        value: isMulti ? selectedIds : selectedIds[0],
        values: choices.map(({ id, label, price }) => ({
          id,
          label,
          price: Number(price || 0),
        })),
        price: optionPrice,
      });
    }

    const unitPrice = Number(item.basePrice) + adjustment;
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      return res.status(400).json({ message: "Customization price is invalid." });
    }
    const subtotalAmount = unitPrice * quantity;
    const serviceCharge = Math.round(subtotalAmount * 0.1);
    const totalAmount = subtotalAmount + serviceCharge;
    const lastOrder = await Order.findOne({ restaurantId: item.restaurant._id })
      .sort({ orderNumber: -1 })
      .select("orderNumber");
    const valuesById = Object.fromEntries(
      snapshots.map((snapshot) => [snapshot.optionId, snapshot.value])
    );
    const [order] = await Order.create([{
      restaurantId: item.restaurant._id,
      orderNumber: (lastOrder?.orderNumber || 1000) + 1,
      tableNumber: table,
      tableId: table,
      sessionId: orderingSession.sessionId,
      orderingSessionTokenHash: orderingSession.tokenHash,
      items: [{
        name: item.name,
        quantity,
        price: unitPrice,
        menuItemId: mongoose.isValidObjectId(item.itemId) ? item.itemId : undefined,
        specialId: mongoose.isValidObjectId(item.itemId) ? "" : item.itemId,
        portionSize:
          item.options.find((option) => option.id === "portionSize")
            ?.choices?.find((choice) => choice.id === valuesById.portionSize)?.label ||
          item.options.find((option) => option.id === "size")
            ?.choices?.find((choice) => choice.id === valuesById.size)?.label ||
          "",
        patty:
          item.options.find((option) => option.id === "patty")
            ?.choices?.find((choice) => choice.id === valuesById.patty)?.label || "",
        seasoning:
          item.options.find((option) => option.id === "spiceLevel")
            ?.choices?.find((choice) => choice.id === valuesById.spiceLevel)?.label || "",
        customizations: snapshots,
        specialInstructions: String(valuesById.specialInstructions || "").slice(0, 120),
        allergyNote: String(valuesById.allergyNote || "").slice(0, 200),
      }],
      subtotalAmount,
      serviceCharge,
      totalAmount,
      status: "Pending",
    }]);

    return res.status(201).json({
      message: "Customized order placed. Waiting for the kitchen to confirm.",
      orderId: order._id,
      order,
      restaurantName: item.restaurant.name,
      restaurantSlug: item.restaurant.slug,
      restaurantId: item.restaurant._id,
      sessionId: orderingSession.sessionId,
      orderingSessionToken: orderingSession.token,
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    console.error("Unable to place customized order:", error);
    return res.status(500).json({
      message: "Unable to place your customized order.",
    });
  }
});

module.exports = router;
