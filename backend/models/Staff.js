
const mongoose = require("mongoose");

const staffSchema = new mongoose.Schema(
  {
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Restaurant",
      default: null,
    },

    staffId: {
      type: String,
      required: true,
      trim: true,
    },

    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },

    position: {
      type: String,
      required: true,
      trim: true,
    },

    joinDate: {
      type: Date,
      default: Date.now,
    },

    monthlySalary: {
      type: Number,
      min: 0,
      default: 0,
    },

    contact: {
      type: String,
      trim: true,
      default: "",
    },

    status: {
      type: String,
      enum: ["Active", "On leave", "Resigned", "Inactive"],
      default: "Active",
    },

    leaveStartDate: {
      type: Date,
      default: null,
    },

    returnDate: {
      type: Date,
      default: null,
    },

    resignationDate: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

staffSchema.index(
  { adminId: 1, staffId: 1 },
  { unique: true }
);

module.exports = mongoose.model("Staff", staffSchema);
