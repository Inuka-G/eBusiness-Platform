import type { Request, Response } from "express";
import { getOrderDetails, InvalidOrderRequest, listOrders } from "../services/order.service.js";
import { OrderReviewError, reviewStandardOrder, type OrderReviewIntegrations } from "../services/orderReview.service.js";
import { advanceOrder, type OrderLifecycleIntegrations } from "../services/orderLifecycle.service.js";
import { cancelOrder, type OrderCancellationIntegrations } from "../services/orderCancellation.service.js";
import {
  createPickMeTrackingVerifier,
  prismaOrderTrackingPersistence,
  updateOrderTracking,
  type OrderTrackingIntegrations,
} from "../services/orderTracking.service.js";

export interface OrderReviewRouteOptions {
  // Resolve only the verified local owner identity placed on the request by Member 1.
  getVerifiedOwnerId(req: Request<{ id: string }>): string | undefined;
  integrations: OrderReviewIntegrations;
  lifecycle?: OrderLifecycleIntegrations;
  cancellation?: OrderCancellationIntegrations;
  tracking?: OrderTrackingIntegrations;
}

function sendOrderError(res: Response, error: unknown, fallback = "Failed to load order information") {
  if (error instanceof InvalidOrderRequest) {
    res.status(400).json({ success: false, message: error.message });
    return;
  }
  res.status(500).json({ success: false, message: fallback });
}

export async function listOrderRecords(req: Request, res: Response) {
  try {
    const delimiter = req.url.indexOf("?");
    const raw = delimiter === -1 ? "" : req.url.slice(delimiter + 1);
    try {
      decodeURIComponent(raw);
    } catch {
      throw new InvalidOrderRequest("Invalid query encoding");
    }
    // Express's default query parser can silently drop parameters past its limit.
    const params = new URLSearchParams(raw);
    const query = Object.fromEntries(params);
    if (params.size !== Object.keys(query).length) {
      throw new InvalidOrderRequest("Repeated order query parameter");
    }
    const data = await listOrders(query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    sendOrderError(res, error);
  }
}

export async function orderDetails(req: Request<{ id: string }>, res: Response) {
  try {
    const data = await getOrderDetails(req.params.id);
    if (data === null) {
      res.status(404).json({ success: false, message: "Order not found" });
      return;
    }
    res.status(200).json({ success: true, data });
  } catch (error) {
    sendOrderError(res, error);
  }
}

export function createOrderReviewHandler(options: OrderReviewRouteOptions) {
  const dispatch = options.lifecycle?.pickMeDispatch;
  const trackingPolicy = options.tracking?.policy;
  const lifecycle = dispatch?.tracking === "required" && !dispatch.verifyTracking && trackingPolicy
    ? {
      ...options.lifecycle,
      pickMeDispatch: {
        ...dispatch,
        verifyTracking: createPickMeTrackingVerifier(
          options.tracking?.persistence ?? prismaOrderTrackingPersistence,
          trackingPolicy,
        ),
      },
    }
    : options.lifecycle;
  return async (req: Request<{ id: string }>, res: Response) => {
    try {
      const ownerId = options.getVerifiedOwnerId(req);
      if (!ownerId) {
        res.status(401).json({ success: false, message: "Verified owner identity is required" });
        return;
      }
      const body: unknown = req.body;
      const action = typeof body === "object" && body !== null && "action" in body ? body.action : undefined;
      const data = action === "cancel"
        ? await cancelOrder(req.params.id, body, ownerId, options.cancellation)
        : action === "advance"
          ? await advanceOrder(req.params.id, body, ownerId, lifecycle)
          : await reviewStandardOrder(req.params.id, body, ownerId, options.integrations);
      res.status(200).json({ success: true, data });
    } catch (error) {
      if (error instanceof OrderReviewError) {
        res.status(error.status).json({ success: false, message: error.message });
        return;
      }
      sendOrderError(res, error, "Failed to review order");
    }
  };
}

export function createOrderTrackingHandler(options: OrderReviewRouteOptions) {
  const tracking = {
    ...options.tracking,
    persistence: options.tracking?.persistence ?? prismaOrderTrackingPersistence,
  };
  return async (req: Request<{ id: string }>, res: Response) => {
    try {
      if (!options.getVerifiedOwnerId(req)) {
        res.status(401).json({ success: false, message: "Verified owner identity is required" });
        return;
      }
      const data = await updateOrderTracking(req.params.id, req.body, tracking);
      res.status(200).json({ success: true, data });
    } catch (error) {
      if (error instanceof OrderReviewError) {
        res.status(error.status).json({ success: false, message: error.message });
        return;
      }
      sendOrderError(res, error, "Failed to update order tracking");
    }
  };
}
