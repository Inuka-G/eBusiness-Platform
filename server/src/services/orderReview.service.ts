import { OrderStatus, OrderType, Prisma } from "@prisma/client";
import prisma from "../config/database.js";
import { InvalidOrderRequest, validateOrderId } from "./order.service.js";

type ReviewRequest =
  | { action: "confirm"; expectedStatus: OrderStatus }
  | { action: "reject"; expectedStatus: OrderStatus; reason: string };

type ReviewEvent = {
  historyId: string;
  orderId: string;
  action: ReviewRequest["action"];
  status: typeof OrderStatus.CONFIRMED | typeof OrderStatus.CANCELLED;
  occurredAt: Date;
};

type ReviewOrder = { id: string; totalAmount: Prisma.Decimal };
type RequestedDelivery = { requestedDate: Date | null; deliveryDate: Date | null };
type Transaction = Prisma.TransactionClient;
type AssessRefund = (
  tx: Transaction,
  order: ReviewOrder,
) => Promise<"required" | "not-required" | "unavailable">;

// Transaction-bound policies used during order review. Owner-confirmation-first
// can leave ingredient reservation to the owner; payment-first policies may require it.
export interface OrderReviewIntegrations {
  confirmation?: {
    paymentWorkflow: "payment-first" | "owner-confirmation-first";
    checkDeliveryDate(
      tx: Transaction,
      order: ReviewOrder & RequestedDelivery,
    ): Promise<"eligible" | "ineligible">;
    checkPayment?(
      tx: Transaction,
      order: ReviewOrder,
    ): Promise<"eligible" | "ineligible" | "unavailable">;
    reserveIngredients?(
      tx: Transaction,
      orderId: string,
    ): Promise<"reserved" | "insufficient" | "unavailable">;
  };
  rejection?: {
    targetStatus: typeof OrderStatus.CANCELLED;
    assessRefund?: AssessRefund;
    recordRefundHandoff?(tx: Transaction, event: ReviewEvent): Promise<void>;
  };
  // Record a durable handoff keyed by historyId if the team agrees to one.
  // The notification owner sends messages only after that record commits.
  recordNotificationHandoff?(tx: Transaction, event: ReviewEvent): Promise<void>;
}

export class OrderReviewError extends Error {
  constructor(public readonly status: 404 | 409 | 503, message: string) {
    super(message);
  }
}

export function validateOrderReason(reason: unknown, action: "Rejection" | "Cancellation"): string {
  if (
    typeof reason !== "string" || reason.length > 500 ||
    reason.trim().length === 0 || reason.includes("\u0000")
  ) {
    throw new InvalidOrderRequest(`${action} reason must be non-blank text of at most 500 characters`);
  }
  return reason.trim();
}

function parseReviewRequest(input: unknown): ReviewRequest {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new InvalidOrderRequest("Expected an order review request object");
  }
  const body = input as Record<string, unknown>;
  const { action, reason } = body;
  if (action !== "confirm" && action !== "reject") {
    throw new InvalidOrderRequest("action must be confirm or reject");
  }
  const expectedStatus = Object.values(OrderStatus).find((status) => status === body.expectedStatus);
  if (!expectedStatus) throw new InvalidOrderRequest("Invalid expectedStatus");

  const allowedKeys = action === "reject"
    ? ["action", "expectedStatus", "reason"]
    : ["action", "expectedStatus"];
  if (Object.keys(body).some((key) => !allowedKeys.includes(key))) {
    throw new InvalidOrderRequest("Unexpected order review field");
  }
  if (action === "confirm") return { action, expectedStatus };
  return { action, expectedStatus, reason: validateOrderReason(reason, "Rejection") };
}

const reviewSelect = {
  id: true,
  orderType: true,
  status: true,
  totalAmount: true,
  requestedDate: true,
  deliveryDate: true,
  items: { select: { product: { select: { isAvailable: true } } } },
} satisfies Prisma.OrderSelect;
type OrderForReview = Prisma.OrderGetPayload<{ select: typeof reviewSelect }>;

async function confirmationReservation(
  tx: Transaction,
  order: OrderForReview,
  policy: OrderReviewIntegrations["confirmation"],
) {
  if (
    policy?.paymentWorkflow !== "payment-first" &&
    policy?.paymentWorkflow !== "owner-confirmation-first"
  ) {
    throw new OrderReviewError(503, "Order confirmation policy is unavailable");
  }
  const { checkPayment } = policy;
  if (order.items.length === 0 || order.items.some((item) => item.product === null)) {
    throw new OrderReviewError(409, "Order contains no items or has a missing catalogue product");
  }
  if (order.items.some((item) => !item.product?.isAvailable)) {
    throw new OrderReviewError(409, "An ordered product is unavailable");
  }
  const { id, totalAmount, requestedDate, deliveryDate } = order;
  if (await policy.checkDeliveryDate(tx, { id, totalAmount, requestedDate, deliveryDate }) !== "eligible") {
    throw new OrderReviewError(409, "Requested delivery date is not eligible");
  }
  if (policy.paymentWorkflow === "payment-first") {
    if (!checkPayment) throw new OrderReviewError(503, "Payment eligibility integration is unavailable");
    const payment = await checkPayment(tx, { id, totalAmount });
    if (payment === "unavailable") throw new OrderReviewError(503, "Payment eligibility integration is unavailable");
    if (payment !== "eligible") throw new OrderReviewError(409, "Order payment is not eligible");
  }
  return policy.reserveIngredients;
}

export async function requireRefundHandoff<Writer>(
  tx: Transaction,
  order: ReviewOrder,
  assessRefund: AssessRefund | undefined,
  writer: Writer | undefined,
) {
  if (!assessRefund) throw new OrderReviewError(503, "Authoritative refund assessment is unavailable");
  const refund = await assessRefund(tx, order);
  if (refund === "unavailable") throw new OrderReviewError(503, "Authoritative refund assessment is unavailable");
  if (refund === "not-required") return undefined;
  if (refund !== "required" || !writer) throw new OrderReviewError(503, "Required refund handoff is unavailable");
  return writer;
}

async function rejectionHandoff(
  tx: Transaction,
  { id, totalAmount }: ReviewOrder,
  policy: OrderReviewIntegrations["rejection"],
) {
  if (policy?.targetStatus !== OrderStatus.CANCELLED || !policy.assessRefund) {
    throw new OrderReviewError(503, "Order rejection policy or refund assessment is unavailable");
  }
  return requireRefundHandoff(tx, { id, totalAmount }, policy.assessRefund, policy.recordRefundHandoff);
}

export async function reviewStandardOrder(
  id: unknown,
  input: unknown,
  ownerId: string,
  integrations: OrderReviewIntegrations = {},
  db: Pick<typeof prisma, "$transaction"> = prisma,
) {
  validateOrderId(id);
  const request = parseReviewRequest(input);
  if (!integrations[request.action === "confirm" ? "confirmation" : "rejection"]) {
    throw new OrderReviewError(503, "Order review policy is unavailable");
  }

  try {
    return await db.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id }, select: reviewSelect });
      if (!order) throw new OrderReviewError(404, "Order not found");
      if (order.orderType !== OrderType.STANDARD) {
        throw new OrderReviewError(409, "Only standard orders can be reviewed here");
      }
      if (order.status !== request.expectedStatus || order.status !== OrderStatus.PENDING_REVIEW) {
        throw new OrderReviewError(409, "Order is no longer in the expected review state");
      }

      const confirming = request.action === "confirm";
      const reserve = confirming
        ? await confirmationReservation(tx, order, integrations.confirmation)
        : undefined;
      const recordRefund = confirming
        ? undefined
        : await rejectionHandoff(tx, order, integrations.rejection);
      const occurredAt = new Date();
      const status = confirming ? OrderStatus.CONFIRMED : OrderStatus.CANCELLED;
      // Claim the transition before reserving so a competing review cannot reserve again.
      const updated = await tx.order.updateMany({
        where: { id, status: request.expectedStatus, orderType: OrderType.STANDARD },
        data: confirming ? { status, confirmedAt: occurredAt } : { status, cancelledAt: occurredAt },
      });
      if (updated.count !== 1) throw new OrderReviewError(409, "Order changed during review");

      if (reserve) {
        const reservation = await reserve(tx, id);
        if (reservation === "insufficient") throw new OrderReviewError(409, "Insufficient ingredient stock");
        if (reservation !== "reserved") throw new OrderReviewError(503, "Inventory reservation integration is unavailable");
      }
      const history = await tx.orderStatusHistory.create({
        data: {
          orderId: id,
          status,
          changedById: ownerId,
          note: request.action === "reject" ? request.reason : null,
          createdAt: occurredAt,
        },
        select: { id: true },
      });
      const event = { historyId: history.id, orderId: id, action: request.action, status, occurredAt };
      await recordRefund?.(tx, event);
      await integrations.recordNotificationHandoff?.(tx, event);
      const timestamp = occurredAt.toISOString();
      return confirming
        ? { id, status: OrderStatus.CONFIRMED, confirmedAt: timestamp }
        : { id, status: OrderStatus.CANCELLED, cancelledAt: timestamp };
    }, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 10_000,
      timeout: 30_000,
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      throw new OrderReviewError(409, "Order review conflicted with another update");
    }
    throw error;
  }
}
