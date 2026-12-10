import { Prisma, type DiscountType, type PromotionOfferType } from "@prisma/client";
import prisma from "../config/database.js";
import type { AuthenticatedUser } from "../types/express.js";

export class CouponServiceError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = "CouponServiceError";
    this.statusCode = statusCode;
  }
}

export interface CouponInput {
  code: string;
  title: string;
  description: string | null;
  discountPercentage: number;
  minOrderAmount: number | null;
  startDate: Date;
  endDate: Date;
  isActive: boolean;
}

export interface CouponPromotionRecord {
  id: string;
  title: string;
  offerType: PromotionOfferType;
  code: string | null;
  description: string | null;
  discountType: DiscountType;
  discountValue: Prisma.Decimal | number;
  minOrderAmount: Prisma.Decimal | number | null;
  startDate: Date;
  endDate: Date;
  isActive: boolean;
}

export interface EvaluatedCoupon {
  promotionId: string;
  code: string;
  title: string;
  discountPercentage: number;
  minOrderAmount: number | null;
  discountCents: number;
  discountAmount: number;
  discountedSubtotal: number;
}

const couponSelect = {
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
  createdAt: true,
  updatedAt: true,
  _count: {
    select: {
      orders: true,
    },
  },
} as const;

type CouponAdminRecord = Prisma.PromotionGetPayload<{ select: typeof couponSelect }>;

const toCents = (amount: number): number => Math.round(amount * 100);

const mapCouponRecord = (coupon: CouponAdminRecord) => ({
  id: coupon.id,
  code: coupon.code ?? "",
  title: coupon.title,
  description: coupon.description,
  discountPercentage: Number(coupon.discountValue),
  minOrderAmount: coupon.minOrderAmount === null ? null : Number(coupon.minOrderAmount),
  startDate: coupon.startDate,
  endDate: coupon.endDate,
  isActive: coupon.isActive,
  usageCount: coupon._count.orders,
  createdAt: coupon.createdAt,
  updatedAt: coupon.updatedAt,
});

/**
 * Normalizes a customer or admin coupon code for lookup and storage.
 */
export const normalizeCouponCode = (code: string): string => code.trim().toUpperCase();

/**
 * Validates a promotion record as a percentage coupon against an order subtotal in cents.
 */
export const evaluatePercentageCoupon = (
  promotion: CouponPromotionRecord | null,
  subtotalCents: number,
  now = new Date(),
): EvaluatedCoupon => {
  if (!promotion || !promotion.code) {
    throw new CouponServiceError(404, "Invalid coupon code.");
  }

  if (promotion.offerType !== "DISCOUNT" || promotion.discountType !== "PERCENTAGE") {
    throw new CouponServiceError(400, "This code is not a percentage discount coupon.");
  }

  if (!promotion.isActive) {
    throw new CouponServiceError(400, "This coupon is currently inactive.");
  }

  if (now < promotion.startDate) {
    throw new CouponServiceError(400, "This coupon is not active yet.");
  }

  if (now > promotion.endDate) {
    throw new CouponServiceError(400, "This coupon has expired.");
  }

  const minOrderAmount =
    promotion.minOrderAmount === null ? null : Number(promotion.minOrderAmount);
  if (minOrderAmount !== null && subtotalCents < toCents(minOrderAmount)) {
    throw new CouponServiceError(
      400,
      `Minimum order of LKR ${minOrderAmount.toFixed(2)} is required to use this coupon.`,
    );
  }

  const discountPercentage = Number(promotion.discountValue);
  if (!Number.isFinite(discountPercentage) || discountPercentage <= 0 || discountPercentage > 100) {
    throw new CouponServiceError(400, "This coupon has an invalid discount percentage.");
  }

  const safeSubtotalCents = Math.max(0, subtotalCents);
  const discountCents = Math.min(
    safeSubtotalCents,
    Math.round((safeSubtotalCents * discountPercentage) / 100),
  );

  return {
    promotionId: promotion.id,
    code: promotion.code,
    title: promotion.title,
    discountPercentage,
    minOrderAmount,
    discountCents,
    discountAmount: discountCents / 100,
    discountedSubtotal: (safeSubtotalCents - discountCents) / 100,
  };
};

export const listCouponsForAdmin = async () => {
  const coupons = await prisma.promotion.findMany({
    where: {
      code: { not: null },
      offerType: "DISCOUNT",
      discountType: "PERCENTAGE",
    },
    orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
    select: couponSelect,
  });

  return coupons.map(mapCouponRecord);
};

export const createCoupon = async (input: CouponInput) => {
  const coupon = await prisma.promotion.create({
    data: {
      title: input.title,
      offerType: "DISCOUNT",
      code: input.code,
      description: input.description,
      discountType: "PERCENTAGE",
      discountValue: new Prisma.Decimal(input.discountPercentage.toFixed(2)),
      minOrderAmount:
        input.minOrderAmount === null
          ? null
          : new Prisma.Decimal(input.minOrderAmount.toFixed(2)),
      startDate: input.startDate,
      endDate: input.endDate,
      isActive: input.isActive,
    },
    select: couponSelect,
  });

  return mapCouponRecord(coupon);
};

export const updateCoupon = async (id: string, input: CouponInput) => {
  const existing = await prisma.promotion.findUnique({
    where: { id },
    select: { id: true, code: true, offerType: true, discountType: true },
  });

  if (!existing || !existing.code || existing.offerType !== "DISCOUNT" || existing.discountType !== "PERCENTAGE") {
    throw new CouponServiceError(404, "Coupon not found.");
  }

  const coupon = await prisma.promotion.update({
    where: { id },
    data: {
      title: input.title,
      offerType: "DISCOUNT",
      code: input.code,
      description: input.description,
      discountType: "PERCENTAGE",
      discountValue: new Prisma.Decimal(input.discountPercentage.toFixed(2)),
      minOrderAmount:
        input.minOrderAmount === null
          ? null
          : new Prisma.Decimal(input.minOrderAmount.toFixed(2)),
      startDate: input.startDate,
      endDate: input.endDate,
      isActive: input.isActive,
    },
    select: couponSelect,
  });

  return mapCouponRecord(coupon);
};

export const deleteCoupon = async (id: string) => {
  const existing = await prisma.promotion.findUnique({
    where: { id },
    select: { id: true, code: true, offerType: true, discountType: true },
  });

  if (!existing || !existing.code || existing.offerType !== "DISCOUNT" || existing.discountType !== "PERCENTAGE") {
    throw new CouponServiceError(404, "Coupon not found.");
  }

  await prisma.promotion.delete({ where: { id } });
};

/**
 * Validates a coupon code against a cart subtotal for checkout preview.
 */
export const validateCouponForSubtotal = async (
  rawCode: string,
  subtotal: number,
  now = new Date(),
) => {
  const code = normalizeCouponCode(rawCode);
  if (!code) {
    throw new CouponServiceError(400, "Enter a coupon code.");
  }
  if (!Number.isFinite(subtotal) || subtotal < 0) {
    throw new CouponServiceError(400, "Subtotal must be a valid non-negative amount.");
  }

  const promotion = await prisma.promotion.findUnique({
    where: { code },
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

  const evaluated = evaluatePercentageCoupon(promotion, toCents(subtotal), now);

  return {
    coupon: {
      id: evaluated.promotionId,
      code: evaluated.code,
      title: evaluated.title,
      discountPercentage: evaluated.discountPercentage,
      minOrderAmount: evaluated.minOrderAmount,
    },
    subtotal: toCents(subtotal) / 100,
    discountAmount: evaluated.discountAmount,
    discountedSubtotal: evaluated.discountedSubtotal,
  };
};

/**
 * Applies a percentage coupon to an existing unpaid order (used during PayHere checkout).
 */
export const applyCouponToOrder = async (
  user: AuthenticatedUser,
  orderId: string,
  rawCode: string,
  now = new Date(),
  db: Pick<typeof prisma, "$transaction"> = prisma,
) => {
  const code = normalizeCouponCode(rawCode);
  if (!code) {
    throw new CouponServiceError(400, "Enter a coupon code.");
  }

  return db.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        orderNumber: true,
        customerId: true,
        status: true,
        subtotal: true,
        deliveryFee: true,
        estimatedCost: true,
        payments: {
          select: { id: true, status: true, provider: true },
        },
      },
    });

    if (!order) {
      throw new CouponServiceError(404, "Order not found.");
    }

    if (user.role !== "OWNER" && order.customerId !== user.id) {
      throw new CouponServiceError(403, "You do not have permission to update this order.");
    }

    if (order.status === "CANCELLED" || order.status === "DELIVERED") {
      throw new CouponServiceError(409, "Coupons cannot be applied to this order.");
    }

    if (order.payments.some((payment) => payment.status === "PAID" || payment.status === "PARTIAL")) {
      throw new CouponServiceError(409, "This order has already received payment.");
    }

    const subtotalCents = toCents(Number(order.subtotal));
    if (subtotalCents <= 0) {
      throw new CouponServiceError(400, "Order subtotal must be greater than zero to apply a coupon.");
    }

    const promotion = await tx.promotion.findUnique({
      where: { code },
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

    const evaluated = evaluatePercentageCoupon(promotion, subtotalCents, now);
    const deliveryFeeCents = toCents(Number(order.deliveryFee));
    const costCents = toCents(Number(order.estimatedCost));
    const newTotalCents = Math.max(0, subtotalCents - evaluated.discountCents + deliveryFeeCents);
    const newTotalAmount = newTotalCents / 100;
    const newEstimatedProfit = (subtotalCents - evaluated.discountCents - costCents) / 100;

    await tx.order.update({
      where: { id: order.id },
      data: {
        promotionId: evaluated.promotionId,
        discountAmount: evaluated.discountAmount,
        totalAmount: newTotalAmount,
        estimatedProfit: newEstimatedProfit,
      },
    });

    const pendingPayments = order.payments.filter((payment) => payment.status === "PENDING");
    if (pendingPayments.length > 0) {
      await tx.payment.updateMany({
        where: { id: { in: pendingPayments.map((payment) => payment.id) } },
        data: { amount: newTotalAmount },
      });
    }

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      coupon: {
        id: evaluated.promotionId,
        code: evaluated.code,
        title: evaluated.title,
        discountPercentage: evaluated.discountPercentage,
      },
      subtotal: subtotalCents / 100,
      discountAmount: evaluated.discountAmount,
      deliveryFee: deliveryFeeCents / 100,
      totalAmount: newTotalAmount,
    };
  });
};

/**
 * Removes an applied coupon from an existing unpaid order.
 */
export const removeCouponFromOrder = async (
  user: AuthenticatedUser,
  orderId: string,
  db: Pick<typeof prisma, "$transaction"> = prisma,
) => {
  return db.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        orderNumber: true,
        customerId: true,
        status: true,
        subtotal: true,
        deliveryFee: true,
        estimatedCost: true,
        payments: {
          select: { id: true, status: true },
        },
      },
    });

    if (!order) {
      throw new CouponServiceError(404, "Order not found.");
    }

    if (user.role !== "OWNER" && order.customerId !== user.id) {
      throw new CouponServiceError(403, "You do not have permission to update this order.");
    }

    if (order.status === "CANCELLED" || order.status === "DELIVERED") {
      throw new CouponServiceError(409, "Coupons cannot be removed from this order.");
    }

    if (order.payments.some((payment) => payment.status === "PAID" || payment.status === "PARTIAL")) {
      throw new CouponServiceError(409, "This order has already received payment.");
    }

    const subtotalCents = toCents(Number(order.subtotal));
    const deliveryFeeCents = toCents(Number(order.deliveryFee));
    const costCents = toCents(Number(order.estimatedCost));
    const newTotalAmount = (subtotalCents + deliveryFeeCents) / 100;
    const newEstimatedProfit = (subtotalCents - costCents) / 100;

    await tx.order.update({
      where: { id: order.id },
      data: {
        promotionId: null,
        discountAmount: 0,
        totalAmount: newTotalAmount,
        estimatedProfit: newEstimatedProfit,
      },
    });

    const pendingPayments = order.payments.filter((payment) => payment.status === "PENDING");
    if (pendingPayments.length > 0) {
      await tx.payment.updateMany({
        where: { id: { in: pendingPayments.map((payment) => payment.id) } },
        data: { amount: newTotalAmount },
      });
    }

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      subtotal: subtotalCents / 100,
      discountAmount: 0,
      deliveryFee: deliveryFeeCents / 100,
      totalAmount: newTotalAmount,
    };
  });
};
