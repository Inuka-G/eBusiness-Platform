import { DeliveryMethod, OrderStatus, Prisma } from "@prisma/client";
import prisma from "../config/database.js";

export class DeliveryServiceError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = "DeliveryServiceError";
    this.statusCode = statusCode;
  }
}

export type DeliveryFilterStatus = "ALL" | "PENDING" | "DELIVERED";

export interface PaidDeliveryOrdersQuery {
  deliveryStatus?: DeliveryFilterStatus;
  deliveryMethod?: DeliveryMethod;
  q?: string;
  page?: number;
  pageSize?: number;
}

export interface PaidDeliveryOrderRecord {
  id: string;
  orderNumber: string;
  orderType: string;
  customDescription: string | null;
  status: OrderStatus;
  deliveryMethod: DeliveryMethod;
  deliveryAddress: string | null;
  deliveryPhone: string | null;
  deliveryDate: string | null;
  requestedDate: string | null;
  deliveryNotes: string | null;
  pickMeTrackingUrl: string | null;
  confirmedAt: string | null;
  preparedAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
  subtotal: number;
  deliveryFee: number;
  discountAmount: number;
  totalAmount: number;
  customer: {
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    address: string | null;
  };
  items: {
    id: string;
    itemName: string;
    quantity: number;
    unitPrice: number;
    subtotal: number;
    notes: string | null;
  }[];
  paidPayment: {
    id: string;
    amount: number;
    method: string;
    provider: string;
    payherePaymentId: string | null;
    referenceNumber: string | null;
    paidAt: string | null;
  } | null;
}

export interface PaidDeliverySummary {
  totalPaidOrders: number;
  pendingDeliveryCount: number;
  completedDeliveryCount: number;
  pickMeCount: number;
  ownerDeliveryCount: number;
  pickupCount: number;
}

export interface PaidDeliveryOrdersResult {
  items: PaidDeliveryOrderRecord[];
  summary: PaidDeliverySummary;
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
}

export interface ConfirmDeliveredResult {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  deliveredAt: string;
  alreadyDelivered: boolean;
}

const VALID_DELIVERY_METHODS = new Set<string>(Object.values(DeliveryMethod));

export function parseDeliveryQuery(
  rawQuery: Readonly<Record<string, unknown>>,
): PaidDeliveryOrdersQuery {
  const deliveryStatusRaw =
    typeof rawQuery.deliveryStatus === "string"
      ? rawQuery.deliveryStatus.trim().toUpperCase()
      : "ALL";

  if (
    deliveryStatusRaw !== "ALL" &&
    deliveryStatusRaw !== "PENDING" &&
    deliveryStatusRaw !== "DELIVERED"
  ) {
    throw new DeliveryServiceError(
      400,
      "deliveryStatus must be ALL, PENDING, or DELIVERED",
    );
  }

  let deliveryMethod: DeliveryMethod | undefined;
  if (
    typeof rawQuery.deliveryMethod === "string" &&
    rawQuery.deliveryMethod.trim() !== "" &&
    rawQuery.deliveryMethod.trim().toUpperCase() !== "ALL"
  ) {
    const candidate = rawQuery.deliveryMethod.trim().toUpperCase();
    if (!VALID_DELIVERY_METHODS.has(candidate)) {
      throw new DeliveryServiceError(400, "Invalid deliveryMethod filter");
    }
    deliveryMethod = candidate as DeliveryMethod;
  }

  const q =
    typeof rawQuery.q === "string" && rawQuery.q.trim().length > 0
      ? rawQuery.q.trim().slice(0, 100)
      : undefined;

  const pageRaw = rawQuery.page !== undefined ? Number(rawQuery.page) : 1;
  const pageSizeRaw =
    rawQuery.pageSize !== undefined ? Number(rawQuery.pageSize) : 25;

  if (!Number.isInteger(pageRaw) || pageRaw < 1) {
    throw new DeliveryServiceError(400, "page must be a positive integer");
  }
  if (!Number.isInteger(pageSizeRaw) || pageSizeRaw < 1 || pageSizeRaw > 50) {
    throw new DeliveryServiceError(
      400,
      "pageSize must be an integer between 1 and 50",
    );
  }

  return {
    deliveryStatus: deliveryStatusRaw,
    deliveryMethod,
    q,
    page: pageRaw,
    pageSize: pageSizeRaw,
  };
}

export function validateDeliveryOrderId(orderId: unknown): string {
  if (
    typeof orderId !== "string" ||
    orderId.trim().length === 0 ||
    orderId.trim().length > 64 ||
    /[\s\u0000-\u001f]/.test(orderId)
  ) {
    throw new DeliveryServiceError(400, "Invalid order ID");
  }
  return orderId.trim();
}

const PAID_ORDERS_BASE_WHERE: Prisma.OrderWhereInput = {
  status: { not: OrderStatus.CANCELLED },
  payments: { some: { status: "PAID" } },
};

export async function listPaidDeliveryOrders(
  query: PaidDeliveryOrdersQuery = {},
  db: Pick<typeof prisma, "order" | "$transaction"> = prisma,
): Promise<PaidDeliveryOrdersResult> {
  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 25;
  const skip = (page - 1) * pageSize;

  const where: Prisma.OrderWhereInput = {
    ...PAID_ORDERS_BASE_WHERE,
  };

  if (query.deliveryStatus === "DELIVERED") {
    where.status = OrderStatus.DELIVERED;
  } else if (query.deliveryStatus === "PENDING") {
    where.status = { notIn: [OrderStatus.DELIVERED, OrderStatus.CANCELLED] };
  }

  if (query.deliveryMethod) {
    where.deliveryMethod = query.deliveryMethod;
  }

  if (query.q) {
    const search = query.q.trim();
    if (search.length > 0) {
      where.OR = [
        { orderNumber: { contains: search, mode: "insensitive" } },
        { customDescription: { contains: search, mode: "insensitive" } },
        { deliveryAddress: { contains: search, mode: "insensitive" } },
        { deliveryPhone: { contains: search, mode: "insensitive" } },
        { customer: { name: { contains: search, mode: "insensitive" } } },
        { customer: { phone: { contains: search, mode: "insensitive" } } },
        { customer: { address: { contains: search, mode: "insensitive" } } },
      ];
    }
  }

  const [orders, totalItems, statusCounts, methodCounts] = await db.$transaction([
    db.order.findMany({
      where,
      skip,
      take: pageSize,
      orderBy: [
        { deliveredAt: { sort: "asc", nulls: "first" } },
        { deliveryDate: { sort: "asc", nulls: "last" } },
        { createdAt: "desc" },
      ],
      select: {
        id: true,
        orderNumber: true,
        orderType: true,
        customDescription: true,
        status: true,
        deliveryMethod: true,
        deliveryAddress: true,
        deliveryPhone: true,
        deliveryDate: true,
        requestedDate: true,
        deliveryNotes: true,
        confirmedAt: true,
        preparedAt: true,
        deliveredAt: true,
        createdAt: true,
        subtotal: true,
        deliveryFee: true,
        discountAmount: true,
        totalAmount: true,
        customer: {
          select: {
            id: true,
            name: true,
            phone: true,
            email: true,
            address: true,
          },
        },
        items: {
          select: {
            id: true,
            itemName: true,
            quantity: true,
            unitPrice: true,
            subtotal: true,
            notes: true,
          },
          orderBy: { id: "asc" },
        },
        payments: {
          where: { status: "PAID" },
          orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
          take: 1,
          select: {
            id: true,
            amount: true,
            method: true,
            provider: true,
            payherePaymentId: true,
            referenceNumber: true,
            paidAt: true,
          },
        },
      },
    }),
    db.order.count({ where }),
    db.order.groupBy({
      by: ["status"],
      where: PAID_ORDERS_BASE_WHERE,
      orderBy: { status: "asc" },
      _count: { _all: true },
    }),
    db.order.groupBy({
      by: ["deliveryMethod"],
      where: PAID_ORDERS_BASE_WHERE,
      orderBy: { deliveryMethod: "asc" },
      _count: { _all: true },
    }),
  ]);

  const summary: PaidDeliverySummary = {
    totalPaidOrders: 0,
    pendingDeliveryCount: 0,
    completedDeliveryCount: 0,
    pickMeCount: 0,
    ownerDeliveryCount: 0,
    pickupCount: 0,
  };

  for (const row of statusCounts) {
    const count =
      typeof row._count === "object" && row._count !== null
        ? (row._count._all ?? 0)
        : 0;
    summary.totalPaidOrders += count;
    if (row.status === OrderStatus.DELIVERED) {
      summary.completedDeliveryCount += count;
    } else {
      summary.pendingDeliveryCount += count;
    }
  }

  for (const row of methodCounts) {
    const count =
      typeof row._count === "object" && row._count !== null
        ? (row._count._all ?? 0)
        : 0;
    if (row.deliveryMethod === DeliveryMethod.PICKME_FLASH) {
      summary.pickMeCount = count;
    } else if (row.deliveryMethod === DeliveryMethod.OWNER_DELIVERY) {
      summary.ownerDeliveryCount = count;
    } else if (row.deliveryMethod === DeliveryMethod.PICKUP) {
      summary.pickupCount = count;
    }
  }

  return {
    items: orders.map((order) => {
      const paidPayment = order.payments[0] ?? null;
      return {
        id: order.id,
        orderNumber: order.orderNumber,
        orderType: order.orderType,
        customDescription: (order as { customDescription?: string | null }).customDescription ?? null,
        status: order.status,
        deliveryMethod: order.deliveryMethod,
        deliveryAddress: order.deliveryAddress,
        deliveryPhone: order.deliveryPhone,
        deliveryDate: order.deliveryDate?.toISOString() ?? null,
        requestedDate: order.requestedDate?.toISOString() ?? null,
        deliveryNotes: order.deliveryNotes,
        pickMeTrackingUrl: null,
        confirmedAt: order.confirmedAt?.toISOString() ?? null,
        preparedAt: order.preparedAt?.toISOString() ?? null,
        deliveredAt: order.deliveredAt?.toISOString() ?? null,
        createdAt: order.createdAt.toISOString(),
        subtotal: Number(order.subtotal),
        deliveryFee: Number(order.deliveryFee),
        discountAmount: Number(order.discountAmount),
        totalAmount: Number(order.totalAmount),
        customer: order.customer,
        items: order.items.map((item) => ({
          id: item.id,
          itemName: item.itemName,
          quantity: item.quantity,
          unitPrice: Number(item.unitPrice),
          subtotal: Number(item.subtotal),
          notes: item.notes,
        })),
        paidPayment: paidPayment
          ? {
              id: paidPayment.id,
              amount: Number(paidPayment.amount),
              method: paidPayment.method,
              provider: paidPayment.provider,
              payherePaymentId: paidPayment.payherePaymentId,
              referenceNumber: paidPayment.referenceNumber,
              paidAt: paidPayment.paidAt?.toISOString() ?? null,
            }
          : null,
      };
    }),
    summary,
    pagination: {
      page,
      pageSize,
      totalItems,
      totalPages: Math.max(1, Math.ceil(totalItems / pageSize)),
    },
  };
}

export async function confirmOrderDelivered(
  rawOrderId: unknown,
  ownerId: string,
  db: Pick<typeof prisma, "$transaction"> = prisma,
): Promise<ConfirmDeliveredResult> {
  const orderId = validateDeliveryOrderId(rawOrderId);

  return db.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        deliveredAt: true,
        payments: {
          where: { status: "PAID" },
          take: 1,
          select: { id: true },
        },
      },
    });

    if (!order) {
      throw new DeliveryServiceError(404, "Order not found");
    }
    if (order.status === OrderStatus.CANCELLED) {
      throw new DeliveryServiceError(
        409,
        "Cancelled orders cannot be marked as delivered",
      );
    }
    if (order.payments.length === 0) {
      throw new DeliveryServiceError(
        409,
        "Only paid orders can be confirmed for delivery here",
      );
    }

    if (order.status === OrderStatus.DELIVERED) {
      return {
        id: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        deliveredAt: (order.deliveredAt ?? new Date()).toISOString(),
        alreadyDelivered: true,
      };
    }

    const now = new Date();
    const updated = await tx.order.updateMany({
      where: {
        id: order.id,
        status: { notIn: [OrderStatus.DELIVERED, OrderStatus.CANCELLED] },
      },
      data: {
        status: OrderStatus.DELIVERED,
        deliveredAt: now,
      },
    });

    if (updated.count !== 1) {
      throw new DeliveryServiceError(
        409,
        "Order status changed while confirming delivery. Please refresh.",
      );
    }

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        status: OrderStatus.DELIVERED,
        changedById: ownerId,
        note: "Delivery confirmed by owner.",
        createdAt: now,
      },
    });

    return {
      id: order.id,
      orderNumber: order.orderNumber,
      status: OrderStatus.DELIVERED,
      deliveredAt: now.toISOString(),
      alreadyDelivered: false,
    };
  });
}
