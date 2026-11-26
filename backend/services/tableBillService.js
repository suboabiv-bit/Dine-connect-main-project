
exports.updateOrderStatus = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.orderId)) {
    return res.status(400).json({
      message: "Invalid order ID.",
    });
  }

  const { status } = req.body || {};

  if ( 
    ![
      "Preparing",
      "Ready",
      "Completed",
      "Cancelled",
    ].includes(status)
  ) {
    return res.status(400).json({
      message: "Choose a valid confirmed-order status.",
    });
  }

  // CANCEL ORDER
  if (status === "Cancelled") {
    const session = await mongoose.startSession();

    try {
      await session.withTransaction(async () => {
        const order = await Order.findById(
          req.params.orderId
        ).session(session);

        if (!order) {
          throw createHttpError(
            "Order not found.",
            404
          );
        }

        if (
          order.status === "Cancelled" ||
          order.status === "Completed"
        ) {
          throw createHttpError(
            "This order cannot be cancelled.",
            409
          );
        }

        // PENDING CONFIRMATION ORDER
        if (order.status === "Pending Confirmation") {

          if (order.billId) {
            const bill = await Bill.findOne({
              _id: order.billId,
              restaurantId: order.restaurantId,
              billStatus: "Open",
              paymentStatus: "Pending",
            }).session(session);

            if (bill) {
              bill.pendingOrders =
                bill.pendingOrders.filter(
                  (id) =>
                    String(id) !== String(order._id)
                );

              await bill.save({ session });
            }

          } else {
            // FIRST ORDER: RELEASE TABLE
            // ONLY IF IT BELONGS TO THIS ORDER

            const table = await Table.findOne({
              restaurantId: order.restaurantId,
              tableNumber: order.tableNumber,
              status: "Occupied",
              pendingOrderId: order._id,
              activeBillId: { $in: [null] },
            }).session(session);

            if (table) {
              table.status = "Available";
              table.pendingOrderId = null;
              table.activeBillId = null;

              await table.save({ session });
            }
          }

          order.status = "Cancelled";
          await order.save({ session });
        }
      });

      const cancelledOrder = await Order.findById(
        req.params.orderId
      ).populate("restaurantId", "name");

      return res.json({
        message: "Order cancelled.",
        order: orderView(
          cancelledOrder,
          cancelledOrder.restaurantId?.name || ""
        ),
      });

    } catch (error) {
      return respondWithError(
        res,
        error,
        "Unable to cancel order."
      );
    } finally {
      await session.endSession();
    }
  }

  // CONFIRMED ORDER STATUS UPDATE
  // SERVICE FUNCTION USES ITS OWN SESSION

  try {
    const order = await updateConfirmedOrderStatus(
      req.params.orderId,
      undefined,
      status
    );

    const restaurant = await Restaurant.findById(
      order.restaurantId
    ).select("name");

    return res.json({
      message: "Order status updated.",
      order: orderView(
        order,
        restaurant?.name || ""
      ),
    });

  } catch (error) {
    return respondWithError(
      res,
      error,
      "Unable to update order status."
    );
  }
};




