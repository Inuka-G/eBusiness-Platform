import { OrderStatus, OrderType, Prisma } from "@prisma/client";
import prisma from "../config/database.js";
import { InvalidOrderRequest, validateOrderId } from "./order.service.js";
import {
  requirePrerequisite,
  type FulfilmentEvent,
  type OrderLifecycleIntegrations,
} from "./orderLifecycle.service.js";
import {
  OrderReviewError,
  requireRefundHandoff,
  validateOrderReason,
  type OrderReviewIntegrations,
} from "./orderReview.service.js";

const cancellationStages = [
  OrderStatus.CONFIRMED,
  OrderStatus.IN_PREPARATION,
  OrderStatus.READY_FOR_DELIVERY,
] as const;
type CancellationStage = (typeof cancellationStages)[number];
type CancellationEvent = Extract<FulfilmentEvent, { action: "cancel" }>;
type Transaction = Prisma.TransactionClient;

// Proposed transactional contracts. A reconciled reservation may have nothing
// left to release. Member 6 owns that decision, consumed quantities and replay safety.
export interface OrderCancellationIntegrations {
  policy?: Partial<Record<OrderType, readonly CancellationStage[]>>;
  verifyCustomHandoff?: OrderLifecycleIntegrations["verifyCustomHandoff"];
  releaseUnusedReservation?(
    tx: Transaction,
    orderId: string,
  ): Promise<{ outcome: "released" | "nothing-to-release" | "conflict" | "unavailable" }>;
  assessRefund?: NonNullable<OrderReviewIntegrations["rejection"]>["assessRefund"];
  recordRefundHandoff?(tx: Transaction, event: CancellationEvent): Promise<void>;
  recordNotificationHandoff?: OrderLifecycleIntegrations["recordNotificationHandoff"];
}

function parseCancellation(input: unknown) {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new InvalidOrderRequest("Expected an order cancellation request object");
  }
  const body = input as Record<string, unknown>;
  if (body.action !== "cancel") throw new InvalidOrderRequest("action must be cancel");
  if (Object.keys(body).some((key) => !["action", "expectedStatus", "reason"].includes(key))) {
    throw new InvalidOrderRequest("Unexpected order cancellation field");
  }
  const expectedStatus = Object.values(OrderStatus).find((status) => status === body.expectedStatus);
  if (!expectedStatus) throw new InvalidOrderRequest("Invalid expectedStatus");
  return { expectedStatus, reason: validateOrderReason(body.reason, "Cancellation") };
}

export async function cancelOrder(
  id: unknown,
  input: unknown,
  ownerId: string,
  integrations?: OrderCancellationIntegrations,
  db: Pick<typeof prisma, "$transaction"> = prisma,
) {
  validateOrderId(id);
  const { expectedStatus, reason } = parseCancellation(input);
  if (!integrations?.policy) throw new OrderReviewError(503, "Order cancellation policy is unavailable");
  const { policy, releaseUnusedReservation } = integrations;

  try {
    return await db.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id },
        select: { orderNumber: true, customerId: true, orderType: true, status: true, totalAmount: true },
      });
      if (!order) throw new OrderReviewError(404, "Order not found");
      if (order.status !== expectedStatus) {
        throw new OrderReviewError(409, "Order is no longer in the expected state");
      }
      const stage = cancellationStages.find((status) => status === order.status);
      if (!stage) throw new OrderReviewError(409, "Order cannot be cancelled from its current state");
      const eligibleStages = policy[order.orderType];
      if (!eligibleStages) throw new OrderReviewError(503, "Cancellation policy is unavailable for this order type");
      if (!eligibleStages.includes(stage)) {
        throw new OrderReviewError(409, "Cancellation is not approved at this stage for this order type");
      }
      if (order.orderType === OrderType.CUSTOM) {
        await requirePrerequisite(tx, id, integrations.verifyCustomHandoff, "Custom order handoff");
      }
      if (!releaseUnusedReservation) {
        throw new OrderReviewError(503, "Unused inventory reservation release is unavailable");
      }
      const recordRefund = await requireRefundHandoff(
        tx, { id, totalAmount: order.totalAmount }, integrations.assessRefund, integrations.recordRefundHandoff,
      );

      const occurredAt = new Date();
      const status = OrderStatus.CANCELLED;
      const updated = await tx.order.updateMany({
        where: { id, orderType: order.orderType, status: expectedStatus },
        data: { status, cancelledAt: occurredAt },
      });
      if (updated.count !== 1) throw new OrderReviewError(409, "Order changed during cancellation");

      const release = await releaseUnusedReservation(tx, id);
      if (release.outcome === "conflict") throw new OrderReviewError(409, "Order inventory reservation could not be reconciled");
      if (release.outcome !== "released" && release.outcome !== "nothing-to-release") {
        throw new OrderReviewError(503, "Unused inventory reservation release is unavailable");
      }
      const history = await tx.orderStatusHistory.create({
        data: { orderId: id, status, note: reason, changedById: ownerId, createdAt: occurredAt },
        select: { id: true },
      });
      const event: CancellationEvent = {
        historyId: history.id,
        action: "cancel",
        orderId: id,
        orderNumber: order.orderNumber,
        customerId: order.customerId,
        previousStatus: stage,
        status,
        occurredAt,
      };
      // These callbacks persist handoffs within the transaction. Workers send only after commit.
      await recordRefund?.(tx, event);
      await integrations.recordNotificationHandoff?.(tx, event);
      return { id, status, cancelledAt: occurredAt.toISOString() };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      throw new OrderReviewError(409, "Order cancellation conflicted with another update");
    }
    throw error;
  }
}
