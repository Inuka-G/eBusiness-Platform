import { randomUUID } from "node:crypto";
import { DeliveryMethod, OrderStatus, OrderType, Prisma } from "@prisma/client";
import prisma from "../config/database.js";
import { InvalidOrderRequest, validateOrderId } from "./order.service.js";
import { requirePrerequisite, type OrderLifecycleIntegrations } from "./orderLifecycle.service.js";
import { OrderReviewError } from "./orderReview.service.js";

// Bound the length of both the submitted text and its canonical stored form.
const maxTrackingUrlLength = 2048;
type TrackingStage = typeof OrderStatus.READY_FOR_DELIVERY | typeof OrderStatus.OUT_FOR_DELIVERY;
type Transaction = Prisma.TransactionClient;

interface TrackingUrlPolicy {
  approvedHosts: readonly string[];
  approvedPortsByHost?: ReadonlyMap<string, readonly string[]>;
}

interface TrackingWrite {
  orderId: string;
  expectedStatus: TrackingStage;
  expectedDeliveryMethod: typeof DeliveryMethod.PICKME_FLASH;
  expectedUpdatedAt: Date;
  expectedUrl: string | null;
  url: string;
}

// The approved adapter must compare all expected values atomically on the Order
// row, change only the link and updatedAt, and return a unique committed revision
// key for this edit. The handoff writer persists that key before commit.
export interface OrderTrackingPersistence {
  readUrl(tx: Transaction, orderId: string): Promise<string | null>;
  writeUrl(tx: Transaction, change: TrackingWrite): Promise<
    | { outcome: "saved"; url: string; updatedAt: Date; revisionId: string }
    | { outcome: "conflict" | "unavailable" }
  >;
}

export const prismaOrderTrackingPersistence: OrderTrackingPersistence = {
  async readUrl(tx, orderId) {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      select: { pickMeTrackingUrl: true },
    });
    return order?.pickMeTrackingUrl ?? null;
  },
  async writeUrl(tx, change) {
    const [saved] = await tx.order.updateManyAndReturn({
      where: {
        id: change.orderId,
        status: change.expectedStatus,
        deliveryMethod: change.expectedDeliveryMethod,
        updatedAt: change.expectedUpdatedAt,
        pickMeTrackingUrl: change.expectedUrl,
      },
      data: { pickMeTrackingUrl: change.url, updatedAt: new Date() },
      select: { pickMeTrackingUrl: true, updatedAt: true },
    });
    if (!saved) return { outcome: "conflict" };
    if (saved.pickMeTrackingUrl === null) throw new Error("Tracking write returned no URL");
    return {
      outcome: "saved",
      url: saved.pickMeTrackingUrl,
      updatedAt: saved.updatedAt,
      revisionId: randomUUID(),
    };
  },
};

export interface OrderTrackingIntegrations {
  policy?: TrackingUrlPolicy & {
    eligibleStages: readonly TrackingStage[];
    notification: "required" | "disabled";
  };
  persistence?: OrderTrackingPersistence;
  verifyCustomHandoff?: OrderLifecycleIntegrations["verifyCustomHandoff"];
  // Persist in the supplied transaction. Deliver after commit.
  recordNotificationHandoff?(tx: Transaction, event: {
    eventId: string;
    orderId: string;
    orderNumber: string;
    customerId: string;
    url: string;
    occurredAt: Date;
  }): Promise<void>;
}

export function validateTrackingUrl(input: unknown, policy?: TrackingUrlPolicy): string {
  if (typeof input !== "string") throw new InvalidOrderRequest("Tracking URL must be a string");
  const value = input.trim();
  const authority = /^https:\/\/([^/?#]+)/i.exec(value)?.[1];
  if (
    value.length > maxTrackingUrlLength || !authority ||
    /[\s\\\u0000-\u001f\u007f]/.test(value) || /[@%]/.test(authority) ||
    /%(?![\da-f]{2})/i.test(value)
  ) {
    throw new InvalidOrderRequest("Tracking URL must be an absolute HTTPS URL of at most 2048 characters without credentials");
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new InvalidOrderRequest("Malformed tracking URL");
  }
  if (url.protocol !== "https:" || url.username || url.password || url.href.length > maxTrackingUrlLength) {
    throw new InvalidOrderRequest("Invalid HTTPS tracking URL");
  }
  if (!policy) throw new OrderReviewError(503, "Tracking update policy is unavailable");
  if (!policy.approvedHosts.length) throw new OrderReviewError(503, "Tracking hostname allowlist is unavailable");
  if (!policy.approvedHosts.some((host) => host.toLowerCase() === url.hostname)) {
    throw new InvalidOrderRequest("Tracking hostname is not approved");
  }
  if (url.port && !policy.approvedPortsByHost?.get(url.hostname)?.includes(url.port)) {
    throw new InvalidOrderRequest("Tracking URL port is not approved");
  }
  return url.href;
}

// Use this as Task 5's verifyTracking only if the team requires a link at dispatch.
export function createPickMeTrackingVerifier(
  persistence: OrderTrackingPersistence,
  policy: TrackingUrlPolicy,
): NonNullable<NonNullable<OrderLifecycleIntegrations["pickMeDispatch"]>["verifyTracking"]> {
  return async (tx, orderId) => {
    if (!policy.approvedHosts.length) return "unavailable";
    const savedUrl = await persistence.readUrl(tx, orderId);
    try {
      validateTrackingUrl(savedUrl, policy);
      return "satisfied";
    } catch (error) {
      if (error instanceof InvalidOrderRequest) return "unsatisfied";
      throw error;
    }
  };
}

export async function updateOrderTracking(
  id: unknown,
  body: unknown,
  integrations?: OrderTrackingIntegrations,
  db: Pick<typeof prisma, "$transaction"> = prisma,
) {
  validateOrderId(id);
  if (typeof body !== "object" || body === null || Array.isArray(body) ||
    Object.keys(body).length !== 1 || !Object.hasOwn(body, "url") || !("url" in body)) {
    throw new InvalidOrderRequest("Expected a request containing only the tracking URL");
  }
  const url = validateTrackingUrl(body.url, integrations?.policy);
  const { policy, persistence } = integrations ?? {};
  if (!policy || (policy.notification !== "required" && policy.notification !== "disabled")) {
    throw new OrderReviewError(503, "Tracking update policy is unavailable");
  }
  if (!persistence) throw new OrderReviewError(503, "Tracking storage is unavailable");

  try {
    return await db.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id },
        select: { orderType: true, deliveryMethod: true, status: true, updatedAt: true, orderNumber: true, customerId: true },
      });
      if (!order) throw new OrderReviewError(404, "Order not found");
      if (order.deliveryMethod !== DeliveryMethod.PICKME_FLASH) {
        throw new OrderReviewError(409, "Tracking links are only supported for PickMe Flash orders");
      }
      const { status, orderType, updatedAt } = order;
      if ((status !== OrderStatus.READY_FOR_DELIVERY && status !== OrderStatus.OUT_FOR_DELIVERY) ||
        !policy.eligibleStages.includes(status)) {
        throw new OrderReviewError(409, "Tracking edits are not approved in the current order state");
      }
      if (orderType === OrderType.CUSTOM) {
        await requirePrerequisite(tx, id, integrations?.verifyCustomHandoff, "Custom order handoff");
      } else if (orderType !== OrderType.STANDARD) {
        throw new OrderReviewError(409, "Order type is not supported for tracking");
      }
      const expectedUrl = await persistence.readUrl(tx, id);
      if (expectedUrl === url) return { id, pickMeTrackingUrl: url, updatedAt: updatedAt.toISOString() };

      const recordNotification = integrations?.recordNotificationHandoff;
      if (policy.notification === "required" && !recordNotification) {
        throw new OrderReviewError(503, "Tracking notification handoff is unavailable");
      }
      const write = await persistence.writeUrl(tx, {
        orderId: id, expectedStatus: status, expectedDeliveryMethod: order.deliveryMethod,
        expectedUpdatedAt: updatedAt, expectedUrl, url,
      });
      if (write.outcome === "conflict") throw new OrderReviewError(409, "Order changed during tracking update");
      if (write.outcome !== "saved") throw new OrderReviewError(503, "Tracking storage is unavailable");
      if (policy.notification === "required") {
        await recordNotification?.(tx, {
          eventId: write.revisionId,
          orderId: id,
          orderNumber: order.orderNumber,
          customerId: order.customerId,
          url: write.url,
          occurredAt: write.updatedAt,
        });
      }
      return { id, pickMeTrackingUrl: write.url, updatedAt: write.updatedAt.toISOString() };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      throw new OrderReviewError(409, "Tracking update conflicted with another order change");
    }
    throw error;
  }
}
