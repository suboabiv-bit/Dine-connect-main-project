const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Bill = require("../models/Bill");
const Order = require("../models/Order");
const Restaurant = require("../models/Restaurant");
const Table = require("../models/Table");
const {
  calculateBillTotal,
  ensureRestaurantTables,
  normalizeTableNumber,
} = require("../services/tableBillService");

const migrate = async () => {
  await connectDB();
  await Promise.all([Bill.init(), Table.init()]);
  const restaurants = await Restaurant.find().select("_id name");
  let migratedOrders = 0;
  let skippedOrders = 0;

  for (const restaurant of restaurants) {
    await ensureRestaurantTables(restaurant._id);
    const unassignedOrders = await Order.find({
      restaurantId: restaurant._id,
      billId: null,
      status: { $in: ["Pending", "Received", "Confirmed", "Preparing", "Ready"] },
    }).sort({ createdAt: 1 });
    const groups = new Map();
    for (const order of unassignedOrders) {
      const tableNumber = normalizeTableNumber(order.tableNumber);
      if (!tableNumber) {
        skippedOrders += 1;
        continue;
      }
      if (!groups.has(tableNumber)) groups.set(tableNumber, []);
      groups.get(tableNumber).push(order);
    }

    for (const [tableNumber, orders] of groups) {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          let bill = await Bill.findOne({
            restaurantId: restaurant._id,
            tableNumber,
            billStatus: "Open",
          }).session(session);
          if (!bill) {
            bill = new Bill({
              restaurantId: restaurant._id,
              tableNumber,
              orders: [],
              totalAmount: 0,
              paymentStatus: "Pending",
              billStatus: "Open",
            });
          }

          const orderIds = orders.map((order) => order._id);
          bill.orders = [...new Set([...bill.orders.map(String), ...orderIds.map(String)])];
          await bill.save({ session });

          await Order.updateMany(
            { _id: { $in: orderIds }, restaurantId: restaurant._id, billId: null },
            [
              {
                $set: {
                  billId: bill._id,
                  tableNumber,
                  status: {
                    $cond: [
                      { $in: ["$status", ["Pending", "Received"]] },
                      "Confirmed",
                      "$status",
                    ],
                  },
                },
              },
            ],
            { session }
          );
          bill.totalAmount = await calculateBillTotal(bill, session);
          await bill.save({ session });

          await Table.updateOne(
            { restaurantId: restaurant._id, tableNumber },
            {
              $set: {
                status: "Occupied",
                activeBillId: bill._id,
                pendingOrderId: null,
              },
            },
            { session }
          );
        });
        migratedOrders += orders.length;
      } finally {
        await session.endSession();
      }
    }
  }

  console.log(`Table and bill migration complete. Orders associated: ${migratedOrders}. Orders skipped (invalid table): ${skippedOrders}.`);
};

migrate()
  .catch((error) => {
    console.error("Table and bill migration failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState) await mongoose.disconnect();
  });
