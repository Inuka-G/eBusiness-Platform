import type { Request, Response } from "express";
import { getOrderDetails, InvalidOrderRequest, listOrders } from "../services/order.service.js";
import { OrderReviewError, reviewStandardOrder, type OrderReviewIntegrations } from "../services/orderReview.service.js";
import { advanceOrder, type OrderLifecycleIntegrations } from "../services/orderLifecycle.service.js";
import { cancelOrder, type OrderCancellationIntegrations } from "../services/orderCancellation.service.js";
import { InventoryError } from "../services/inventory.service.js";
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
      if (error instanceof InvalidOrderRequest) {
        sendOrderError(res, error, "Failed to review order");
        return;
      }
      if (error instanceof InventoryError && error.statusCode >= 400 && error.statusCode < 500) {
        res.status(error.statusCode).json({ success: false, message: error.message });
        return;
      }
      if (error instanceof OrderReviewError) {
        res.status(error.status).json({ success: false, message: error.message });
        return;
      }
      console.error("Failed to review order:", error);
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
import type {
  DeliveryMethod,
  PaymentMethod,
} from "@prisma/client";
import {
  createStandardOrder,
  OrderServiceError,
  type CreateStandardOrderInput,
} from "../services/order.service.js";

const DELIVERY_METHODS: DeliveryMethod[] = [
  "PICKME_FLASH",
  "OWNER_DELIVERY",
  "PICKUP",
];
const PAYMENT_METHODS: PaymentMethod[] = ["ONLINE", "BANK_TRANSFER", "CASH"];
const DELIVERY_AREAS = [
  "Dalugama",
  "Kelaniya",
  "Kiribathgoda",
  "Makola",
  "Kadawatha",
] as const;

export const submitStandardOrder = async (
  req: Request,
  res: Response,
): Promise<void> => {
  if (!req.user) {
    res.status(401).json({ success: false, message: "Authentication required" });
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const rawItems = Array.isArray(body.items) ? body.items : [];
  const items = rawItems.map((raw) => {
    const item = (raw ?? {}) as Record<string, unknown>;
    return {
      productId: typeof item.productId === "string" ? item.productId.trim() : "",
      quantity: typeof item.quantity === "number" ? item.quantity : Number.NaN,
    };
  });

  if (
    typeof body.deliveryArea !== "string" ||
    !DELIVERY_AREAS.includes(body.deliveryArea as (typeof DELIVERY_AREAS)[number])
  ) {
    res.status(400).json({ success: false, message: "Choose a supported delivery area." });
    return;
  }
  if (
    typeof body.deliveryMethod !== "string" ||
    !DELIVERY_METHODS.includes(body.deliveryMethod as DeliveryMethod)
  ) {
    res.status(400).json({ success: false, message: "Choose a valid delivery method." });
    return;
  }
  if (
    typeof body.paymentMethod !== "string" ||
    !PAYMENT_METHODS.includes(body.paymentMethod as PaymentMethod)
  ) {
    res.status(400).json({ success: false, message: "Choose a valid payment method." });
    return;
  }

  if (
    typeof body.deliveryAddress !== "string" ||
    typeof body.deliveryPhone !== "string" ||
    typeof body.deliveryDate !== "string"
  ) {
    res.status(400).json({ success: false, message: "Complete all required delivery details." });
    return;
  }

  if (
    body.couponCode !== undefined &&
    body.couponCode !== null &&
    typeof body.couponCode !== "string"
  ) {
    res.status(400).json({ success: false, message: "Invalid coupon code." });
    return;
  }

  const couponCode =
    typeof body.couponCode === "string" && body.couponCode.trim()
      ? body.couponCode.trim()
      : undefined;

  const input: CreateStandardOrderInput = {
    items,
    deliveryArea: body.deliveryArea as CreateStandardOrderInput["deliveryArea"],
    deliveryAddress: body.deliveryAddress,
    deliveryPhone: body.deliveryPhone,
    deliveryDate: body.deliveryDate,
    deliveryMethod: body.deliveryMethod as DeliveryMethod,
    deliveryNotes:
      typeof body.deliveryNotes === "string" ? body.deliveryNotes : undefined,
    paymentMethod: body.paymentMethod as CreateStandardOrderInput["paymentMethod"],
    couponCode,
  };

  try {
    const order = await createStandardOrder(req.user, input);
    res.status(201).json({ success: true, data: order });
  } catch (error) {
    if (error instanceof OrderServiceError) {
      res.status(error.statusCode).json({ success: false, message: error.message });
      return;
    }
    console.error("Failed to create standard order:", error);
    res.status(500).json({
      success: false,
      message: "Could not submit your order. Please try again.",
    });
  }
};
