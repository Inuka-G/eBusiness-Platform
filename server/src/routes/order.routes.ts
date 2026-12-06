import { Router, type ErrorRequestHandler, type RequestHandler } from "express";
import {
  createOrderReviewHandler,
  createOrderTrackingHandler,
  listOrderRecords,
  orderDetails,
  type OrderReviewRouteOptions,
} from "../controllers/order.controller.js";

const handleMalformedPath: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (error instanceof URIError) {
    res.status(400).json({ success: false, message: "Invalid order ID" });
    return;
  }
  next(error);
};

// Mount only after Member 1 supplies verified authentication and active-owner authorization.
export function createOrderRouter(
  authenticate: RequestHandler,
  requireOwner: RequestHandler,
  review?: OrderReviewRouteOptions,
) {
  const router = Router();
  router.use(authenticate, requireOwner);
  router.get("/", listOrderRecords);
  router.get("/:id", orderDetails);
  if (review) {
    router.patch("/:id/status", createOrderReviewHandler(review));
    router.patch("/:id/tracking", createOrderTrackingHandler(review));
  }
  router.use(handleMalformedPath);
  return router;
}
