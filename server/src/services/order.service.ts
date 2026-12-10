import { randomUUID } from "node:crypto";
import { OrderStatus, OrderType, Prisma, type DeliveryMethod, type PaymentMethod } from "@prisma/client";
import prisma from "../config/database.js";
import type { AuthenticatedUser } from "../types/express.js";
import {
  CouponServiceError,
  evaluatePercentageCoupon,
  normalizeCouponCode,
  type EvaluatedCoupon,
} from "./coupon.service.js";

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
  promotion: {
    select: {
      code: true,
      title: true,
      discountValue: true,
    },
  },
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
    promotion: order.promotion
      ? {
          code: order.promotion.code,
          title: order.promotion.title,
          discountPercentage: Number(order.promotion.discountValue),
        }
      : null,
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
const DELIVERY_FEES: Record<string, number> = {
  Dalugama: 250,
  Kelaniya: 250,
  Kiribathgoda: 300,
  Makola: 350,
  Kadawatha: 400,
};

export interface CreateStandardOrderInput {
  items: { productId: string; quantity: number }[];
  deliveryArea: keyof typeof DELIVERY_FEES;
  deliveryAddress: string;
  deliveryPhone: string;
  deliveryDate: string;
  deliveryMethod: DeliveryMethod;
  deliveryNotes?: string;
  paymentMethod: Extract<PaymentMethod, "ONLINE" | "BANK_TRANSFER" | "CASH">;
  couponCode?: string;
}

export class OrderServiceError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = "OrderServiceError";
    this.statusCode = statusCode;
  }
}

const toCents = (amount: number): number => Math.round(amount * 100);

export const createStandardOrder = async (
  customer: AuthenticatedUser,
  input: CreateStandardOrderInput,
  db: Pick<typeof prisma, "$transaction"> = prisma,
) => {
  if (!input.items.length || input.items.length > 30) {
    throw new OrderServiceError(400, "Add between 1 and 30 products to your order.");
  }
  if (new Set(input.items.map((item) => item.productId)).size !== input.items.length) {
    throw new OrderServiceError(400, "Each product can only appear once in the order.");
  }
  if (!Object.hasOwn(DELIVERY_FEES, input.deliveryArea)) {
    throw new OrderServiceError(400, "Choose a supported delivery area.");
  }
  if (!input.deliveryAddress.trim()) {
    throw new OrderServiceError(400, "Delivery address is required.");
  }
  if (!input.deliveryDate || Number.isNaN(Date.parse(input.deliveryDate))) {
    throw new OrderServiceError(400, "Choose a valid delivery date.");
  }
  if (!customer.phone || customer.phone !== input.deliveryPhone) {
    throw new OrderServiceError(400, "Verify the mobile number used for this order.");
  }

  const normalizedCouponCode = input.couponCode ? normalizeCouponCode(input.couponCode) : "";

  return db.$transaction(async (tx) => {
    const products = await tx.product.findMany({
      where: { id: { in: input.items.map((item) => item.productId) } },
      select: {
        id: true,
        name: true,
        sellingPrice: true,
        estimatedCost: true,
        isAvailable: true,
      },
    });
    const productsById = new Map(products.map((product) => [product.id, product]));

    for (const item of input.items) {
      if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 50) {
        throw new OrderServiceError(400, "Product quantities must be between 1 and 50.");
      }
      const product = productsById.get(item.productId);
      if (!product) throw new OrderServiceError(404, "A selected product no longer exists.");
      if (!product.isAvailable) {
        throw new OrderServiceError(409, `${product.name} is currently unavailable.`);
      }
    }

    const orderItems = input.items.map((item) => {
      const product = productsById.get(item.productId)!;
      const unitPrice = Number(product.sellingPrice);
      const estimatedUnitCost = Number(product.estimatedCost);
      const subtotal = (toCents(unitPrice) * item.quantity) / 100;
      return {
        productId: product.id,
        itemName: product.name,
        quantity: item.quantity,
        unitPrice,
        estimatedUnitCost,
        subtotal,
      };
    });

    const subtotalCents = orderItems.reduce(
      (sum, item) => sum + toCents(item.subtotal),
      0,
    );
    const costCents = orderItems.reduce(
      (sum, item) => sum + toCents(item.estimatedUnitCost) * item.quantity,
      0,
    );

    let appliedCoupon: EvaluatedCoupon | null = null;
    if (normalizedCouponCode) {
      const promotion = await tx.promotion.findUnique({
        where: { code: normalizedCouponCode },
        select: {
          id: true,
          title: true,
          offerType: true,
          code: true,
          description: true,
          discountType: true,
          discountValue: true,
          minOrderAmount: true,
          startDate: true,
          endDate: true,
          isActive: true,
        },
      });
      try {
        appliedCoupon = evaluatePercentageCoupon(promotion, subtotalCents);
      } catch (error) {
        if (error instanceof CouponServiceError) {
          throw new OrderServiceError(error.statusCode, error.message);
        }
        throw error;
      }
    }

    const discountCents = appliedCoupon?.discountCents ?? 0;
    const discountAmount = discountCents / 100;
    const deliveryFee = input.deliveryMethod === "PICKUP"
      ? 0
      : DELIVERY_FEES[input.deliveryArea];
    const totalAmount = Math.max(0, subtotalCents - discountCents + toCents(deliveryFee)) / 100;
    const orderNumber = `ORD-${randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`;
    const deliveryNotes = [
      `Area: ${input.deliveryArea}`,
      input.deliveryNotes?.trim(),
    ]
      .filter(Boolean)
      .join("\n");

    const order = await tx.order.create({
      data: {
        orderNumber,
        customerId: customer.id,
        orderType: "STANDARD",
        status: "PENDING_REVIEW",
        deliveryMethod: input.deliveryMethod,
        deliveryAddress: input.deliveryAddress.trim(),
        deliveryPhone: input.deliveryPhone,
        deliveryDate: new Date(input.deliveryDate),
        requestedDate: new Date(input.deliveryDate),
        deliveryFee,
        deliveryNotes,
        subtotal: subtotalCents / 100,
        discountAmount,
        totalAmount,
        promotionId: appliedCoupon?.promotionId ?? null,
        estimatedCost: costCents / 100,
        estimatedProfit: (subtotalCents - discountCents - costCents) / 100,
        customerNotes: input.deliveryNotes?.trim() || null,
        items: { create: orderItems },
        statusHistory: {
          create: {
            status: "PENDING_REVIEW",
            note: appliedCoupon
              ? `Customer submitted a standard order for owner review (Coupon ${appliedCoupon.code} · ${appliedCoupon.discountPercentage}% off applied).`
              : "Customer submitted a standard order for owner review.",
            changedById: customer.id,
          },
        },
        payments: {
          create: {
            provider: input.paymentMethod === "ONLINE" ? "PAYHERE" : "MANUAL",
            method: input.paymentMethod,
            status: "PENDING",
            amount: totalAmount,
            currency: "LKR",
            notes: "Payment preference recorded; order awaits owner review.",
          },
        },
      },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        subtotal: true,
        discountAmount: true,
        deliveryFee: true,
        totalAmount: true,
        createdAt: true,
      },
    });

    return {
      ...order,
      subtotal: Number(order.subtotal),
      discountAmount: order.discountAmount !== undefined ? Number(order.discountAmount) : discountAmount,
      deliveryFee: Number(order.deliveryFee),
      totalAmount: Number(order.totalAmount),
      couponCode: appliedCoupon?.code ?? null,
      discountPercentage: appliedCoupon?.discountPercentage ?? null,
      paymentMethod: input.paymentMethod,
    };
  });
};
