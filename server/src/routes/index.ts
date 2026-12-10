import { Router } from "express";
import authRoutes from "./auth.routes.js";
import deliveryRoutes from "./delivery.routes.js";
import financeRoutes from "./finance.routes.js";
import inventoryRoutes from "./inventory.routes.js";
import paymentRoutes from "./payment.routes.js";
import couponRoutes from "./coupon.routes.js";
import promotionRoutes from "./promotion.routes.js";
import quotationRoutes from "./quotation.routes.js";
import orderRoutes from "./order.routes.js";
import { createOrderRouter } from "./order.routes.js";
import productRoutes from "./product.routes.js";
import reviewRoutes from "./review.routes.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/rbac.middleware.js";
import { deductIngredientsOnConfirmInTx } from "../services/inventory.service.js";

const router = Router();

router.get("/health", (_req, res) => {
  res.status(200).json({
    success: true,
    status: "ok",
    timestamp: new Date().toISOString(),
  });
});

router.use("/auth", authRoutes);
router.use("/delivery", deliveryRoutes);
router.use("/finance", financeRoutes);
router.use("/inventory", inventoryRoutes);
router.use("/payments", paymentRoutes);
router.use("/coupons", couponRoutes);
router.use("/promotions", promotionRoutes);
router.use("/orders", createOrderRouter(authenticate, requireRole("OWNER"), {
  getVerifiedOwnerId: (req) => req.user?.id,
  integrations: {
    confirmation: {
      paymentWorkflow: "owner-confirmation-first",
      checkDeliveryDate: async (_tx, order) => {
        const deliveryDate = order.requestedDate ?? order.deliveryDate;
        if (!deliveryDate) return "ineligible";
        const requestedDay = Date.UTC(
          deliveryDate.getUTCFullYear(),
          deliveryDate.getUTCMonth(),
          deliveryDate.getUTCDate(),
        );
        const today = new Date();
        const todayStart = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
        return requestedDay >= todayStart ? "eligible" : "ineligible";
      },
      reserveIngredients: deductIngredientsOnConfirmInTx,
    },
  },
}));
router.use("/quotations", quotationRoutes);
router.use("/orders", orderRoutes);
router.use("/products", productRoutes);
router.use("/reviews", reviewRoutes);

export default router;
