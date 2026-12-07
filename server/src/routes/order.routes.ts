import { Router, type ErrorRequestHandler, type RequestHandler } from "express";
import {
  createOrderReviewHandler,
  createOrderTrackingHandler,
  listOrderRecords,
  orderDetails,
  submitStandardOrder,
  type OrderReviewRouteOptions,
} from "../controllers/order.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/rbac.middleware.js";

const handleMalformedPath: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (error instanceof URIError) {
    res.status(400).json({ success: false, message: "Invalid order ID" });
    return;
  }
  next(error);
};

export function createOrderRouter(
  ownerAuthenticate: RequestHandler,
  requireOwner: RequestHandler,
  review?: OrderReviewRouteOptions,
) {
  const router = Router();
  router.get("/", ownerAuthenticate, requireOwner, listOrderRecords);
  router.get("/:id", ownerAuthenticate, requireOwner, orderDetails);
  if (review) {
    router.patch("/:id/status", ownerAuthenticate, requireOwner, createOrderReviewHandler(review));
    router.patch("/:id/tracking", ownerAuthenticate, requireOwner, createOrderTrackingHandler(review));
  }
  router.use(handleMalformedPath);
  return router;
}

const customerOrderRouter = Router();
customerOrderRouter.post("/", authenticate, requireRole("CUSTOMER"), submitStandardOrder);

// Live owner writes require approved policies and transaction-aware integrations.
customerOrderRouter.use(createOrderRouter(authenticate, requireRole("OWNER")));

export default customerOrderRouter;
