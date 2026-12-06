import { Router } from "express";
import {
  createDemoOrder,
  createPayment,
  getPaymentStatus,
  handlePayHereNotify,
  listOrdersForCheckout,
} from "../controllers/payment.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

const router = Router();

router.post("/create", authenticate, createPayment);
router.post("/notify", handlePayHereNotify);
router.get("/status/:orderId", authenticate, getPaymentStatus);
router.get("/orders", authenticate, listOrdersForCheckout);
router.post("/demo-order", authenticate, createDemoOrder);

export default router;
