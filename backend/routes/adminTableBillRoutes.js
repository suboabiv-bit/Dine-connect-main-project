const express = require("express");
const requireSession = require("../middleware/requireSession");
const controller = require("../controllers/adminTableBillController");

const router = express.Router();

router.use(
  requireSession,
  (req, res, next) => {
    if (req.user.role !== "admin") {
      return res.status(403).json({
        message: "Admin access only.",
      });
    }

    return next();
  }
);

// Orders
router.get("/orders", controller.getOrders);
router.post(
  "/orders/:orderId/confirm",
  controller.confirmOrder
);
router.patch(
  "/orders/:orderId/status",
  controller.updateOrderStatus
);

// Tables
router.get("/tables", controller.getTables);

// Bills
router.get("/bills/:billId", controller.getBill);
router.post(
  "/bills/:billId/payment",
  controller.recordPayment
);
router.post(
  "/bills/:billId/close",
  controller.closeBill
);

// Menu management
router.get("/menu-items", controller.getMenuItems);
router.post("/menu-items", controller.createMenuItem);
router.patch(
  "/menu-items/:itemId",
  controller.updateMenuItem
);
router.delete(
  "/menu-items/:itemId",
  controller.deleteMenuItem
);

module.exports = router;