import { Router } from "express";
import authRoutes from "./auth.routes.js";
import financeRoutes from "./finance.routes.js";
import inventoryRoutes from "./inventory.routes.js";
import paymentRoutes from "./payment.routes.js";
import quotationRoutes from "./quotation.routes.js";
import orderRoutes from "./order.routes.js";
import productRoutes from "./product.routes.js";

const router = Router();

router.get("/health", (_req, res) => {
  res.status(200).json({
    success: true,
    status: "ok",
    timestamp: new Date().toISOString(),
  });
});

router.use("/auth", authRoutes);
router.use("/finance", financeRoutes);
router.use("/inventory", inventoryRoutes);
router.use("/payments", paymentRoutes);
router.use("/quotations", quotationRoutes);
router.use("/orders", orderRoutes);
router.use("/products", productRoutes);

export default router;
