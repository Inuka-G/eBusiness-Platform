import { Router } from "express";
import {
  confirmClientPayment,
  createDemoOrder,
  createPayment,
  getPaymentStatus,
  handlePayHereNotify,
  listAdminPayments,
  listOrdersForCheckout,
} from "../controllers/payment.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/rbac.middleware.js";

const router = Router();

router.get("/admin", authenticate, requireRole("OWNER"), listAdminPayments);
router.post("/create", authenticate, createPayment);
router.post("/confirm", authenticate, confirmClientPayment);
router.post("/notify", handlePayHereNotify);
router.get("/status/:orderId", authenticate, getPaymentStatus);
router.get("/orders", authenticate, listOrdersForCheckout);
router.post("/demo-order", authenticate, createDemoOrder);

export default router;
