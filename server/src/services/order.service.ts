import { OrderStatus, OrderType, Prisma } from "@prisma/client";
import prisma from "../config/database.js";

export class InvalidOrderRequest extends Error {}

export function validateOrderId(id: unknown): asserts id is string {
  if (typeof id !== "string" || id.length !== 25 || !/^c[a-z0-9]{24}$/.test(id)) {
    throw new InvalidOrderRequest("Invalid order ID");
  }
}

const listQueryKeys = new Set(["status", "orderType", "q", "page", "pageSize"]);

function enumFilter<T extends string>(
  value: unknown,
  allowed: readonly T[],
  name: string,
): T | undefined {
  if (value === undefined) return undefined;
  const match = allowed.find((option) => option === value);
  if (match === undefined) throw new InvalidOrderRequest(`Invalid ${name}`);
  return match;
}

function positiveInteger(value: unknown, fallback: number, name: string): number {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^[1-9]/.test(value) || /\D/.test(value)) {
    throw new InvalidOrderRequest(`${name} must be a positive integer`);
  }
  const number = Number(value);
  if (!Number.isSafeInteger(number)) {
    throw new InvalidOrderRequest(`${name} is too large`);
  }
  return number;
}

function parseListQuery(query: Readonly<Record<string, unknown>>) {
  for (const key of Object.keys(query)) {
    if (!listQueryKeys.has(key)) {
      throw new InvalidOrderRequest("Unsupported order query parameter");
    }
  }
  const status = enumFilter(query.status, Object.values(OrderStatus) as readonly OrderStatus[], "status");
  const orderType = enumFilter(query.orderType, Object.values(OrderType) as readonly OrderType[], "orderType");
  const page = positiveInteger(query.page, 1, "page");
  const pageSize = positiveInteger(query.pageSize, 20, "pageSize");
  if (pageSize > 50) throw new InvalidOrderRequest("pageSize must be at most 50");
  const skip = (page - 1) * pageSize;
  if (!Number.isSafeInteger(skip)) throw new InvalidOrderRequest("page is too large");

  const search = query.q;
  if (search !== undefined && (
    typeof search !== "string" || search.length > 100 ||
    /[\u0000-\u001f\u007f\ufffd]/.test(search) || search.trim().length === 0
  )) {
    throw new InvalidOrderRequest("q must be non-blank text of at most 100 characters");
  }

  return { status, orderType, page, pageSize, skip, search: search?.trim() };
}

const paymentSelect = {
  status: true,
  amount: true,
  method: true,
  paidAt: true,
} satisfies Prisma.PaymentSelect;

const listSelect = {
  id: true,
  orderNumber: true,
  orderType: true,
  status: true,
  customer: { select: { name: true } },
  requestedDate: true,
  deliveryDate: true,
  deliveryMethod: true,
  totalAmount: true,
  createdAt: true,
  payments: {
    select: paymentSelect,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  },
} satisfies Prisma.OrderSelect;

const detailSelect = {
  ...listSelect,
  pickMeTrackingUrl: true,
  customer: { select: { name: true, email: true, phone: true } },
  deliveryAddress: true,
  deliveryPhone: true,
  deliveryNotes: true,
  customerNotes: true,
  ownerNotes: true,
  subtotal: true,
  discountAmount: true,
  deliveryFee: true,
  confirmedAt: true,
  preparedAt: true,
  deliveredAt: true,
  cancelledAt: true,
  updatedAt: true,
  items: {
    select: { id: true, itemName: true, quantity: true, unitPrice: true, subtotal: true, notes: true },
  },
  statusHistory: {
    select: { id: true, status: true, note: true, createdAt: true, changedById: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  },
} satisfies Prisma.OrderSelect;

type ListOrder = Prisma.OrderGetPayload<{ select: typeof listSelect }>;

function serializeListFields<T extends ListOrder>({ payments, ...order }: T) {
  return {
    ...order,
    totalAmount: order.totalAmount.toFixed(2),
    requestedDate: order.requestedDate?.toISOString() ?? null,
    deliveryDate: order.deliveryDate?.toISOString() ?? null,
    createdAt: order.createdAt.toISOString(),
    paymentRecords: payments.map((payment) => ({
      status: payment.status,
      amount: payment.amount.toFixed(2),
      method: payment.method,
      paidAt: payment.paidAt?.toISOString() ?? null,
    })),
  };
}

export async function listOrders(
  query: Readonly<Record<string, unknown>>,
  db: Pick<typeof prisma, "order" | "$transaction"> = prisma,
) {
  const { status, orderType, page, pageSize, skip, search } = parseListQuery(query);
  const where: Prisma.OrderWhereInput = { status, orderType };
  if (search !== undefined) {
    // Prisma contains uses PostgreSQL LIKE patterns. Treat input as literal text.
    const contains = search.replace(/[\\%_]/g, "\\$&");
    where.OR = [
      { orderNumber: { contains, mode: "insensitive" } },
      { customer: { name: { contains, mode: "insensitive" } } },
    ];
  }

  const [orders, totalItems] = await db.$transaction([
    db.order.findMany({
      where,
      skip,
      take: pageSize,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: listSelect,
    }),
    db.order.count({ where }),
  ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });

  return {
    items: orders.map(serializeListFields),
    pagination: { page, pageSize, totalItems, totalPages: Math.ceil(totalItems / pageSize) },
  };
}

export async function getOrderDetails(id: unknown, db: Pick<typeof prisma, "order"> = prisma) {
  validateOrderId(id);
  const order = await db.order.findUnique({ where: { id }, select: detailSelect });
  if (order === null) return null;
  return {
    ...serializeListFields(order),
    subtotal: order.subtotal.toFixed(2),
    discountAmount: order.discountAmount.toFixed(2),
    deliveryFee: order.deliveryFee.toFixed(2),
    updatedAt: order.updatedAt.toISOString(),
    confirmedAt: order.confirmedAt?.toISOString() ?? null,
    preparedAt: order.preparedAt?.toISOString() ?? null,
    deliveredAt: order.deliveredAt?.toISOString() ?? null,
    cancelledAt: order.cancelledAt?.toISOString() ?? null,
    items: order.items.map((item) => ({
      ...item,
      unitPrice: item.unitPrice.toFixed(2),
      subtotal: item.subtotal.toFixed(2),
    })),
    statusHistory: order.statusHistory.map((entry) => ({
      ...entry,
      createdAt: entry.createdAt.toISOString(),
    })),
  };
}
