import { Router } from "express";
import {
  createPromotionHandler,
  getActivePromotions,
  getAdminPromotions,
  updatePromotionHandler,
} from "../controllers/promotion.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/rbac.middleware.js";

const router = Router();

router.get("/", getActivePromotions);
router.get("/admin", authenticate, requireRole("OWNER"), getAdminPromotions);
router.post("/", authenticate, requireRole("OWNER"), createPromotionHandler);
router.patch("/:id", authenticate, requireRole("OWNER"), updatePromotionHandler);

export default router;
