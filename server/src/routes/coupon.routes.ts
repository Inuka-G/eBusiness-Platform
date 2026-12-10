import { Router } from "express";
import {
  applyCouponToOrderHandler,
  createCouponHandler,
  deleteCouponHandler,
  getAdminCouponsHandler,
  removeCouponFromOrderHandler,
  updateCouponHandler,
  validateCouponHandler,
} from "../controllers/coupon.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/rbac.middleware.js";

const router = Router();

router.post("/validate", validateCouponHandler);
router.post("/apply/:orderId", authenticate, requireRole("CUSTOMER", "OWNER"), applyCouponToOrderHandler);
router.delete("/apply/:orderId", authenticate, requireRole("CUSTOMER", "OWNER"), removeCouponFromOrderHandler);

router.get("/admin", authenticate, requireRole("OWNER"), getAdminCouponsHandler);
router.post("/", authenticate, requireRole("OWNER"), createCouponHandler);
router.patch("/:id", authenticate, requireRole("OWNER"), updateCouponHandler);
router.delete("/:id", authenticate, requireRole("OWNER"), deleteCouponHandler);

export default router;
