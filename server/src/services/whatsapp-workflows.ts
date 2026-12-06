import type { OrderStatus, Prisma, PrismaClient, User } from "@prisma/client";
import { createOrderStatusNotifier } from "./order-whatsapp.service.js";
import { normalizePhoneNumber, type createWhatsAppNotifier } from "./whatsapp.service.js";
import { saveInboxMessage } from "./whatsapp-inbox.service.js";

type Recipient = Pick<User, "id" | "isActive" | "phone" | "whatsappVerifiedPhone" | "whatsappOptedInAt">;
export type WhatsAppWorkflowEvent =
  | { kind: "saved_order_status"; orderId: string; previousStatus: OrderStatus; status: OrderStatus }
  | { kind: "quotation_ready"; requestId: string; amountLkr: string }
  | { kind: "pickme_tracking"; orderId: string; trackingUrl: string };

const nextOrderStatus: Partial<Record<OrderStatus, OrderStatus>> = {
  PENDING_REVIEW: "CONFIRMED",
  QUOTED: "CONFIRMED",
  CONFIRMED: "IN_PREPARATION",
  IN_PREPARATION: "READY_FOR_DELIVERY",
  READY_FOR_DELIVERY: "OUT_FOR_DELIVERY",
  OUT_FOR_DELIVERY: "DELIVERED",
};

const customerFields = {
  id: true,
  isActive: true,
  phone: true,
  whatsappVerifiedPhone: true,
  whatsappOptedInAt: true,
} as const;

export class WorkflowError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

function eligiblePhone(customer: Recipient) {
  if (!customer.isActive || !customer.whatsappOptedInAt || customer.phone !== customer.whatsappVerifiedPhone) return null;
  if (!customer.whatsappVerifiedPhone) return null;
  try {
    return normalizePhoneNumber(customer.whatsappVerifiedPhone);
  } catch {
    return null;
  }
}

export async function queueWhatsAppNotification(tx: Prisma.TransactionClient, customer: Recipient, payload: WhatsAppWorkflowEvent) {
  const recipientPhone = eligiblePhone(customer);
  if (!recipientPhone) return null;
  const entry = await tx.whatsAppOutbox.create({
    data: { customerId: customer.id, recipientPhone, payload },
    select: { id: true },
  });
  return entry.id;
}

function changedConcurrently(): never {
  throw new WorkflowError(409, "This record changed. Reload it and try again.");
}

export function createWhatsAppWorkflows(db: PrismaClient) {
  return {
    changeOrderStatus(orderNumber: string, expectedStatus: string, status: string) {
      return db.$transaction(async (tx) => {
        const order = await tx.order.findUnique({
          where: { orderNumber },
          include: { customer: { select: customerFields }, quotation: { select: { status: true } } },
        });
        if (!order) throw new WorkflowError(404, "Order not found.");
        if (order.status === status) return { status, notificationId: null };
        if (order.status !== expectedStatus) changedConcurrently();

        const canCancel = status === "CANCELLED" && order.status !== "OUT_FOR_DELIVERY" && !!nextOrderStatus[order.status];
        const next = canCancel ? "CANCELLED" : nextOrderStatus[order.status];
        if (!next || status !== next) throw new WorkflowError(409, "That order status change is unavailable.");
        if (next === "CONFIRMED" && order.orderType === "CUSTOM" && order.quotation?.status !== "ACCEPTED") {
          throw new WorkflowError(409, "The custom quotation must be accepted before confirmation.");
        }

        const now = new Date();
        const dates = {
          CONFIRMED: { confirmedAt: now },
          READY_FOR_DELIVERY: { preparedAt: now },
          DELIVERED: { deliveredAt: now },
          CANCELLED: { cancelledAt: now },
        } satisfies Partial<Record<OrderStatus, Prisma.OrderUpdateManyMutationInput>>;
        const update = await tx.order.updateMany({
          where: { id: order.id, status: order.status },
          data: { status: next, ...(dates[next as keyof typeof dates] ?? {}) },
        });
        if (update.count !== 1) changedConcurrently();
        await tx.orderStatusHistory.create({ data: { orderId: order.id, status: next } });
        const notificationId = await queueWhatsAppNotification(tx, order.customer, {
          kind: "saved_order_status",
          orderId: order.orderNumber,
          previousStatus: order.status,
          status: next,
        });
        return { status: next, notificationId };
      });
    },

    publishQuotation(quotationNumber: string) {
      return db.$transaction(async (tx) => {
        const quote = await tx.quotation.findUnique({
          where: { quotationNumber },
          include: { customer: { select: customerFields } },
        });
        if (!quote) throw new WorkflowError(404, "Quotation not found.");
        if (quote.status === "SENT") return { status: quote.status, notificationId: null };
        if (quote.status !== "DRAFT") throw new WorkflowError(409, "Only a draft quotation can be published.");
        if (quote.totalQuotedPrice.lte(0)) throw new WorkflowError(409, "Set a positive quotation total before publishing.");
        const update = await tx.quotation.updateMany({
          where: { id: quote.id, status: "DRAFT", updatedAt: quote.updatedAt },
          data: { status: "SENT", sentAt: new Date() },
        });
        if (update.count !== 1) changedConcurrently();
        const notificationId = await queueWhatsAppNotification(tx, quote.customer, {
          kind: "quotation_ready",
          requestId: quote.quotationNumber,
          amountLkr: quote.totalQuotedPrice.toFixed(2),
        });
        return { status: "SENT", notificationId };
      });
    },

    savePickMeTracking(orderNumber: string, trackingUrl: string) {
      let url: URL;
      try {
        url = new URL(trackingUrl);
      } catch {
        throw new WorkflowError(400, "Enter a valid HTTPS tracking link.");
      }
      if (url.protocol !== "https:" || url.username || url.password || url.href.length > 2048) {
        throw new WorkflowError(400, "Enter a valid HTTPS tracking link.");
      }
      return db.$transaction(async (tx) => {
        const order = await tx.order.findUnique({
          where: { orderNumber },
          include: { customer: { select: customerFields } },
        });
        if (!order) throw new WorkflowError(404, "Order not found.");
        if (order.deliveryMethod !== "PICKME_FLASH" || order.status !== "OUT_FOR_DELIVERY") {
          throw new WorkflowError(409, "Tracking links are available for dispatched PickMe Flash orders.");
        }
        if (order.pickMeTrackingUrl === url.href) return { trackingUrl: url.href, notificationId: null };
        const update = await tx.order.updateMany({
          where: { id: order.id, status: order.status, deliveryMethod: order.deliveryMethod, pickMeTrackingUrl: order.pickMeTrackingUrl },
          data: { pickMeTrackingUrl: url.href },
        });
        if (update.count !== 1) changedConcurrently();
        const notificationId = await queueWhatsAppNotification(tx, order.customer, {
          kind: "pickme_tracking",
          orderId: order.orderNumber,
          trackingUrl: url.href,
        });
        return { trackingUrl: url.href, notificationId };
      });
    },
  };
}

export async function dispatchWhatsAppOutbox(db: PrismaClient, notify: ReturnType<typeof createWhatsAppNotifier>) {
  const notifyOrder = createOrderStatusNotifier(notify);
  const pending = await db.whatsAppOutbox.findMany({
    where: { status: "PENDING" },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: 20,
    select: { id: true },
  });
  for (const { id } of pending) {
    const claim = await db.whatsAppOutbox.updateMany({
      where: { id, status: "PENDING" },
      data: { status: "PROCESSING" },
    });
    if (claim.count !== 1) continue;

    const item = await db.whatsAppOutbox.findUnique({ where: { id }, include: { customer: { select: customerFields } } });
    if (!item) continue;
    let status: "ACCEPTED" | "SKIPPED" | "FAILED" = "SKIPPED";
    let messageId: string | undefined;
    let text: string | undefined;
    try {
      if (eligiblePhone(item.customer) === item.recipientPhone) {
        const event = item.payload as WhatsAppWorkflowEvent;
        const customer = { phoneNumber: item.recipientPhone, optedIn: true };
        const result = event.kind === "saved_order_status"
          ? await notifyOrder({ ...event, ...customer })
          : await notify({ ...event, ...customer });
        if (result?.status === "accepted") {
          status = "ACCEPTED";
          messageId = result.messageId;
          text = result.text;
        } else if (result?.status === "preview") {
          status = "FAILED";
        }
      }
    } catch {
      status = "FAILED";
    }
    // A failed or interrupted request is not retried automatically. Meta may already have accepted it.
    await db.$transaction(async (tx) => {
      if (messageId && text) {
        await saveInboxMessage(tx, {
          phone: item.recipientPhone, direction: "OUTBOUND", text, happenedAt: new Date(), providerId: messageId, outboxId: id,
        });
      }
      await tx.whatsAppOutbox.updateMany({ where: { id, status: "PROCESSING" }, data: { status, messageId } });
    });
  }
}
