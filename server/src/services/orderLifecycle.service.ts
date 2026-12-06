import { DeliveryMethod, OrderStatus, OrderType, Prisma } from "@prisma/client";
import prisma from "../config/database.js";
import { InvalidOrderRequest, validateOrderId } from "./order.service.js";
import { OrderReviewError } from "./orderReview.service.js";

type Transaction = Prisma.TransactionClient;
type PrerequisiteResult = "satisfied" | "unsatisfied" | "unavailable";
type CheckPrerequisite = (tx: Transaction, orderId: string) => Promise<PrerequisiteResult>;

export type FulfilmentEvent = {
  historyId: string;
  orderId: string;
  orderNumber: string;
  customerId: string;
  previousStatus: OrderStatus;
  occurredAt: Date;
} & (
  | { action: "advance"; status: OrderStatus }
  | { action: "cancel"; status: typeof OrderStatus.CANCELLED }
);
type RecordFulfilmentHandoff = (tx: Transaction, event: FulfilmentEvent) => Promise<void>;

// Proposed Member 4 integration contracts. Adapters use the supplied transaction
// for database work. Message delivery and other external calls happen after commit.
export interface OrderLifecycleIntegrations {
  verifyReservation?: CheckPrerequisite; // Member 6, read-only.
  readiness?: {
    preparedAt: "on-readiness";
    usage: "required" | "handled-elsewhere";
  };
  finalizeOrVerifyUsage?: CheckPrerequisite; // Member 6, after claiming readiness.
  verifyCustomHandoff?: CheckPrerequisite; // Member 5, read-only, using the existing order ID.
  pickupCompletion?: "approved";
  pickMeDispatch?: {
    tracking: "required" | "not-required";
    verifyTracking?: CheckPrerequisite;
  };
  recordNotificationHandoff?: RecordFulfilmentHandoff;
}

function parseAdvancement(input: unknown) {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new InvalidOrderRequest("Expected an order advancement request object");
  }
  const body = input as Record<string, unknown>;
  if (body.action !== "advance") throw new InvalidOrderRequest("action must be advance");
  if (Object.keys(body).some((key) => !["action", "expectedStatus", "targetStatus"].includes(key))) {
    throw new InvalidOrderRequest("Unexpected order advancement field");
  }
  const statuses = Object.values(OrderStatus);
  const expectedStatus = statuses.find((status) => status === body.expectedStatus);
  const targetStatus = statuses.find((status) => status === body.targetStatus);
  if (!expectedStatus) throw new InvalidOrderRequest("Invalid expectedStatus");
  if (!targetStatus) throw new InvalidOrderRequest("Invalid targetStatus");
  return { expectedStatus, targetStatus };
}

function canAdvance(from: OrderStatus, to: OrderStatus, method: DeliveryMethod): boolean {
  const pickup = method === DeliveryMethod.PICKUP;
  const delivery = method === DeliveryMethod.PICKME_FLASH || method === DeliveryMethod.OWNER_DELIVERY;
  if (!pickup && !delivery) return false;
  switch (from) {
    case OrderStatus.CONFIRMED:
      return to === OrderStatus.IN_PREPARATION;
    case OrderStatus.IN_PREPARATION:
      return to === OrderStatus.READY_FOR_DELIVERY;
    case OrderStatus.READY_FOR_DELIVERY:
      return to === (pickup ? OrderStatus.DELIVERED : OrderStatus.OUT_FOR_DELIVERY);
    case OrderStatus.OUT_FOR_DELIVERY:
      return delivery && to === OrderStatus.DELIVERED;
    default:
      return false;
  }
}

export async function requirePrerequisite(
  tx: Transaction,
  orderId: string,
  check: CheckPrerequisite | undefined,
  label: string,
) {
  const result = await check?.(tx, orderId);
  if (result === "satisfied") return;
  if (result === "unsatisfied") throw new OrderReviewError(409, `${label} prerequisite is not satisfied`);
  throw new OrderReviewError(503, `${label} integration is unavailable`);
}

export async function advanceOrder(
  id: unknown,
  input: unknown,
  ownerId: string,
  integrations?: OrderLifecycleIntegrations,
  db: Pick<typeof prisma, "$transaction"> = prisma,
) {
  validateOrderId(id);
  const { expectedStatus, targetStatus } = parseAdvancement(input);
  if (!integrations) throw new OrderReviewError(503, "Order advancement policy is unavailable");

  try {
    return await db.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id },
        select: { orderNumber: true, customerId: true, orderType: true, status: true, deliveryMethod: true },
      });
      if (!order) throw new OrderReviewError(404, "Order not found");
      const { status, orderType, deliveryMethod } = order;
      if (orderType !== OrderType.STANDARD && orderType !== OrderType.CUSTOM) {
        throw new OrderReviewError(409, "Order type is not supported for fulfilment");
      }
      if (status !== expectedStatus) throw new OrderReviewError(409, "Order is no longer in the expected state");
      if (!canAdvance(status, targetStatus, deliveryMethod)) {
        throw new OrderReviewError(409, "Order transition is not allowed for this state and delivery method");
      }
      if (orderType === OrderType.CUSTOM) {
        await requirePrerequisite(tx, id, integrations.verifyCustomHandoff, "Custom order handoff");
      }
      if (targetStatus === OrderStatus.IN_PREPARATION) {
        await requirePrerequisite(tx, id, integrations.verifyReservation, "Inventory reservation");
      }
      const markingReady = targetStatus === OrderStatus.READY_FOR_DELIVERY;
      const delivering = targetStatus === OrderStatus.DELIVERED;
      const readiness = integrations.readiness;
      if (markingReady && (readiness?.preparedAt !== "on-readiness" ||
        (readiness.usage !== "required" && readiness.usage !== "handled-elsewhere"))) {
        throw new OrderReviewError(503, "Preparation timestamp and usage policy is unavailable");
      }
      const requiresUsage = markingReady && readiness?.usage === "required";
      if (requiresUsage && !integrations.finalizeOrVerifyUsage) {
        throw new OrderReviewError(503, "Ingredient usage finalization integration is unavailable");
      }
      if (delivering && deliveryMethod === DeliveryMethod.PICKUP && integrations.pickupCompletion !== "approved") {
        throw new OrderReviewError(503, "Pickup completion policy is unavailable");
      }
      if (targetStatus === OrderStatus.OUT_FOR_DELIVERY && deliveryMethod === DeliveryMethod.PICKME_FLASH) {
        const dispatch = integrations.pickMeDispatch;
        if (dispatch?.tracking !== "required" && dispatch?.tracking !== "not-required") {
          throw new OrderReviewError(503, "PickMe dispatch policy is unavailable");
        }
        if (dispatch.tracking === "required") {
          await requirePrerequisite(tx, id, dispatch.verifyTracking, "PickMe tracking");
        }
      }

      const occurredAt = new Date();
      const updated = await tx.order.updateMany({
        where: { id, status: expectedStatus, orderType, deliveryMethod },
        data: {
          status: targetStatus,
          ...(markingReady ? { preparedAt: occurredAt } : {}),
          ...(delivering ? { deliveredAt: occurredAt } : {}),
        },
      });
      if (updated.count !== 1) throw new OrderReviewError(409, "Order changed during advancement");
      if (requiresUsage) {
        await requirePrerequisite(tx, id, integrations.finalizeOrVerifyUsage, "Ingredient usage");
      }
      const history = await tx.orderStatusHistory.create({
        data: { orderId: id, status: targetStatus, changedById: ownerId, createdAt: occurredAt },
        select: { id: true },
      });
      // The history ID is the durable handoff's proposed deduplication key.
      await integrations.recordNotificationHandoff?.(tx, {
        historyId: history.id,
        action: "advance",
        orderId: id,
        orderNumber: order.orderNumber,
        customerId: order.customerId,
        previousStatus: status,
        status: targetStatus,
        occurredAt,
      });
      return {
        id,
        status: targetStatus,
        ...(markingReady ? { preparedAt: occurredAt.toISOString() } : {}),
        ...(delivering ? { deliveredAt: occurredAt.toISOString() } : {}),
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      throw new OrderReviewError(409, "Order advancement conflicted with another update");
    }
    throw error;
  }
}
