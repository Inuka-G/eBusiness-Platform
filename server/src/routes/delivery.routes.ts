import { Router } from "express";
import {
  confirmOrderDeliveredHandler,
  listPaidDeliveryOrdersHandler,
} from "../controllers/delivery.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/rbac.middleware.js";

const router = Router();

router.get(
  "/orders",
  authenticate,
  requireRole("OWNER"),
  listPaidDeliveryOrdersHandler,
);
router.patch(
  "/orders/:id/confirm-delivered",
  authenticate,
  requireRole("OWNER"),
  confirmOrderDeliveredHandler,
);

export default router;
