const mongoose = require("mongoose");

const billSchema = new mongoose.Schema(
  {
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Restaurant",
      required: true,
      index: true,
    },
    tableNumber: {
      type: String,
      required: true,
      trim: true,
    },
    orders: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
    }],
    pendingOrders: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
    }],
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    paymentStatus: {
      type: String,
      enum: ["Pending", "Paid"],
      default: "Pending",
    },
    billStatus: {
      type: String,
      enum: ["Open", "Closed"],
      default: "Open",
    },
    orderingSessionTokenHash: {
      type: String,
      default: "",
      select: false,
    },
    paidAt: {
      type: Date,
      default: null,
    },
    paidBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    closedAt: {
      type: Date,
      default: null,
    },
    closedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    paymentAmount: {
      type: Number,
      default: null,
    },
  },
  { timestamps: true }
);

billSchema.index(
  { restaurantId: 1, tableNumber: 1 },
  { unique: true, partialFilterExpression: { billStatus: "Open" } }
);

module.exports = mongoose.model("Bill", billSchema);
