import { Router } from "express";
import authRoutes from "./auth.routes.js";
import deliveryRoutes from "./delivery.routes.js";
import financeRoutes from "./finance.routes.js";
import inventoryRoutes from "./inventory.routes.js";
import paymentRoutes from "./payment.routes.js";
import quotationRoutes from "./quotation.routes.js";
import orderRoutes from "./order.routes.js";
import { createOrderRouter } from "./order.routes.js";
import productRoutes from "./product.routes.js";
import reviewRoutes from "./review.routes.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/rbac.middleware.js";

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
router.use("/orders", createOrderRouter(authenticate, requireRole("OWNER")));
router.use("/quotations", quotationRoutes);
router.use("/orders", orderRoutes);
router.use("/products", productRoutes);
router.use("/reviews", reviewRoutes);

export default router;
