import { Router } from "express";
import {
  adminRequests,
  createRequest,
  customerRequests,
  customerResponse,
  ingredients,
  markQuotationSent,
  requestCustomOrderFullPayment,
  upsertQuotation,
} from "../controllers/quotation.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/rbac.middleware.js";

const router = Router();

router.use(authenticate);
router.post("/requests", requireRole("CUSTOMER"), createRequest);
router.get("/mine", requireRole("CUSTOMER"), customerRequests);
router.patch("/:quotationId/respond", requireRole("CUSTOMER"), customerResponse);

router.get("/admin/requests", requireRole("OWNER"), adminRequests);
router.get("/admin/ingredients", requireRole("OWNER"), ingredients);
router.put("/admin/orders/:orderId", requireRole("OWNER"), upsertQuotation);
router.post("/admin/:quotationId/send", requireRole("OWNER"), markQuotationSent);
router.post(
  "/admin/orders/:orderId/notify-full-payment",
  requireRole("OWNER"),
  requestCustomOrderFullPayment,
);

export default router;
