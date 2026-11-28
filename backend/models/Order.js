const mongoose = require("mongoose");

const orderSchema = new mongoose.Schema(
  {
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Restaurant",
      required: true,
      index: true,
    },

    orderNumber: {
      type: Number,
      required: true,
    },

    tableNumber: {
      type: String,
      required: true,
    },
    tableId: {
      type: String,
      default: "",
    },
    sessionId: {
      type: String,
      default: "",
      index: true,
    },
    sessionClosedAt: {
      type: Date,
      default: null,
    },
    hiddenForCustomer: {
      type: Boolean,
      default: false,
    },
    customerClearedAt: {
      type: Date,
      default: null,
    },

    billId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Bill",
      default: null,
      index: true,
    },

    orderingSessionTokenHash: {
      type: String,
      default: "",
      select: false,
    },

    items: [
      {
        name: {
          type: String,
          required: true,
        },

        quantity: {
          type: Number,
          required: true,
        },

        price: {
          type: Number,
          required: true,
        },
        menuItemId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "FoodItem",
        },
        specialId: {
          type: String,
          default: "",
        },
        portionSize: {
          type: String,
          default: "",
        },
        patty: {
          type: String,
          default: "",
        },
        seasoning: {
          type: String,
          default: "",
        },
        customizations: {
          type: [{
            optionId: String,
            label: String,
            type: String,
            value: mongoose.Schema.Types.Mixed,
            values: [{
              id: String,
              label: String,
              price: Number,
            }],
            price: Number,
          }],
          default: [],
        },
        allergyNote: {
          type: String,
          default: "",
          maxlength: 200,
        },
        addOns: {
          type: [{
            id: String,
            name: String,
            price: Number,
          }],
          default: [],
        },
        removedIngredients: {
          type: [String],
          default: [],
        },
        drink: {
          type: String,
          default: "",
        },
        specialInstructions: {
          type: String,
          default: "",
          maxlength: 120,
        },
      },
    ],

    totalAmount: {
      type: Number,
      required: true,
    },
    subtotalAmount: {
      type: Number,
      default: 0,
    },
    serviceCharge: {
      type: Number,
      default: 0,
    },

    status: {
      type: String,
      enum: [
        "Order Received",
        "Pending Confirmation",
        "Confirmed",
        "Pending",
        "Preparing",
        "Ready",
        "Served",
        "Completed",
        "Cancelled",
        "Received",
      ],
      default: "Order Received",
    },
    estimatedMinutes: {
      type: Number,
      min: 1,
      max: 180,
      default: null,
    },
    confirmedAt: {
      type: Date,
      default: null,
    },
    estimatedReadyAt: {
      type: Date,
      default: null,
    },
    readyAt: {
      type: Date,
      default: null,
    },
    servedAt: {
      type: Date,
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Order", orderSchema);
