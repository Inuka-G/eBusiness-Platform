import { Router } from "express";
import financeRoutes from "./finance.routes.js";

const router = Router();

router.get("/health", (_req, res) => {
  res.status(200).json({
    success: true,
    status: "ok",
    timestamp: new Date().toISOString(),
  });
});

router.use("/finance", financeRoutes);

export default router;
