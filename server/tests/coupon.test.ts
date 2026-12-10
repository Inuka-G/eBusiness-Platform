import assert from "node:assert/strict";
import test from "node:test";
import type { Request, Response } from "express";
import { validateCouponPayload } from "../src/controllers/coupon.controller.js";
import apiRoutes from "../src/routes/index.js";
import {
  applyCouponToOrder,
  CouponServiceError,
  evaluatePercentageCoupon,
  removeCouponFromOrder,
  type CouponPromotionRecord,
} from "../src/services/coupon.service.js";
import {
  createStandardOrder,
  OrderServiceError,
  type CreateStandardOrderInput,
} from "../src/services/order.service.js";
import type { AuthenticatedUser } from "../src/types/express.js";

const customer: AuthenticatedUser = {
  id: "c" + "a".repeat(24),
  authId: "firebase-customer",
  email: null,
  name: "Sample Customer",
  phone: "+94770000000",
  address: null,
  role: "CUSTOMER",
  isActive: true,
  createdAt: new Date("2026-12-01T00:00:00.000Z"),
  updatedAt: new Date("2026-12-01T00:00:00.000Z"),
};

const otherCustomer: AuthenticatedUser = {
  ...customer,
  id: "c" + "f".repeat(24),
  authId: "firebase-other",
  phone: "+94779999999",
};

const makeCoupon = (
  overrides: Partial<CouponPromotionRecord> = {},
): CouponPromotionRecord => ({
  id: "c" + "c".repeat(24),
  title: "15% Weekend Treat",
  offerType: "DISCOUNT",
  code: "SAVE15",
  description: "15% off standard orders",
  discountType: "PERCENTAGE",
  discountValue: 15,
  minOrderAmount: null,
  startDate: new Date("2026-12-01T00:00:00.000Z"),
  endDate: new Date("2026-12-31T23:59:59.999Z"),
  isActive: true,
  ...overrides,
});

function routeRequest(method: string, url: string, body?: unknown) {
  return new Promise<{ status: number; body: unknown }>((resolve, reject) => {
    let status = 200;
    const req = { method, url, headers: {}, body } as unknown as Request;
    const res = {
      status(code: number) {
        status = code;
        return this;
      },
      json(payload: unknown) {
        resolve({ status, body: payload });
        return this;
      },
    } as Response;
    apiRoutes(req, res, (error?: unknown) => {
      if (error) reject(error);
      else resolve({ status: 404, body: null });
    });
  });
}

test("validateCouponPayload accepts valid percentage coupons and normalizes code", () => {
  const result = validateCouponPayload({
    code: "  hasi_10  ",
    title: "  Holiday 10% Off  ",
    description: "  For weekend orders  ",
    discountPercentage: 10,
    minOrderAmount: 2000,
    startDate: "2026-12-01",
    endDate: "2026-12-31",
    isActive: true,
  });

  assert.equal(result.error, undefined);
  assert.ok(result.data);
  assert.equal(result.data.code, "HASI_10");
  assert.equal(result.data.title, "Holiday 10% Off");
  assert.equal(result.data.description, "For weekend orders");
  assert.equal(result.data.discountPercentage, 10);
  assert.equal(result.data.minOrderAmount, 2000);
  assert.equal(result.data.isActive, true);
});

test("validateCouponPayload rejects invalid percentages, codes, and date ranges", () => {
  const base = {
    code: "SAVE10",
    title: "Save 10",
    discountPercentage: 10,
    minOrderAmount: null,
    startDate: "2026-12-01",
    endDate: "2026-12-10",
    isActive: true,
  };

  assert.match(
    validateCouponPayload({ ...base, code: "!" }).error ?? "",
    /Coupon code must be 2–32 characters/,
  );
  assert.match(
    validateCouponPayload({ ...base, discountPercentage: 0 }).error ?? "",
    /greater than 0 and at most 100/,
  );
  assert.match(
    validateCouponPayload({ ...base, discountPercentage: 105 }).error ?? "",
    /greater than 0 and at most 100/,
  );
  assert.match(
    validateCouponPayload({ ...base, minOrderAmount: -50 }).error ?? "",
    /non-negative amount/,
  );
  assert.match(
    validateCouponPayload({ ...base, startDate: "2026-12-20", endDate: "2026-12-10" }).error ?? "",
    /End date must be on or after/,
  );
});

test("evaluatePercentageCoupon calculates exact percentage discount in cents", () => {
  const now = new Date("2026-12-10T12:00:00.000Z");
  const coupon = makeCoupon({ discountValue: 15, minOrderAmount: 1000 });

  const evaluated = evaluatePercentageCoupon(coupon, 123450, now);
  assert.equal(evaluated.discountPercentage, 15);
  assert.equal(evaluated.discountCents, 18518);
  assert.equal(evaluated.discountAmount, 185.18);
  assert.equal(evaluated.discountedSubtotal, 1049.32);

  const fullDiscount = evaluatePercentageCoupon(
    makeCoupon({ discountValue: 100 }),
    50000,
    now,
  );
  assert.equal(fullDiscount.discountAmount, 500);
  assert.equal(fullDiscount.discountedSubtotal, 0);
});

test("evaluatePercentageCoupon rejects missing, inactive, scheduled, expired, non-percentage, and below-minimum coupons", () => {
  const now = new Date("2026-12-10T12:00:00.000Z");

  assert.throws(
    () => evaluatePercentageCoupon(null, 500000, now),
    (err: unknown) => err instanceof CouponServiceError && err.statusCode === 404,
  );
  assert.throws(
    () => evaluatePercentageCoupon(makeCoupon({ isActive: false }), 500000, now),
    /inactive/,
  );
  assert.throws(
    () =>
      evaluatePercentageCoupon(
        makeCoupon({ startDate: new Date("2026-12-15T00:00:00.000Z") }),
        500000,
        now,
      ),
    /not active yet/,
  );
  assert.throws(
    () =>
      evaluatePercentageCoupon(
        makeCoupon({ endDate: new Date("2026-12-05T00:00:00.000Z") }),
        500000,
        now,
      ),
    /expired/,
  );
  assert.throws(
    () =>
      evaluatePercentageCoupon(
        makeCoupon({ discountType: "FIXED", discountValue: 500 }),
        500000,
        now,
      ),
    /not a percentage discount coupon/,
  );
  assert.throws(
    () =>
      evaluatePercentageCoupon(
        makeCoupon({ minOrderAmount: 3000 }),
        250000,
        now,
      ),
    /Minimum order of LKR 3000\.00/,
  );
});

test("createStandardOrder applies percentage coupon discount to total, profit, and payment amount", async () => {
  const cakeId = "c" + "b".repeat(24);
  const coupon = makeCoupon({
    code: "SAVE10",
    discountValue: 10,
    startDate: new Date("2020-01-01T00:00:00.000Z"),
    endDate: new Date("2099-12-31T23:59:59.999Z"),
  });

  let createdData: Record<string, unknown> | undefined;
  const tx = {
    product: {
      findMany: async () => [
        {
          id: cakeId,
          name: "Chocolate Cake",
          sellingPrice: 2500,
          estimatedCost: 1200,
          isAvailable: true,
        },
      ],
    },
    promotion: {
      findUnique: async ({ where }: { where: { code: string } }) =>
        where.code === "SAVE10" ? coupon : null,
    },
    order: {
      create: async (args: { data: Record<string, unknown> }) => {
        createdData = args.data;
        return {
          id: "c" + "e".repeat(24),
          orderNumber: args.data.orderNumber,
          status: args.data.status,
          subtotal: args.data.subtotal,
          discountAmount: args.data.discountAmount,
          deliveryFee: args.data.deliveryFee,
          totalAmount: args.data.totalAmount,
          createdAt: new Date("2026-12-10T00:00:00.000Z"),
        };
      },
    },
  };

  const db = {
    $transaction: async (callback: (transaction: typeof tx) => Promise<unknown>) =>
      callback(tx),
  } as unknown as NonNullable<Parameters<typeof createStandardOrder>[2]>;

  const input: CreateStandardOrderInput = {
    items: [{ productId: cakeId, quantity: 2 }],
    deliveryArea: "Makola",
    deliveryAddress: "12 Sample Road",
    deliveryPhone: customer.phone!,
    deliveryDate: "2026-12-20",
    deliveryMethod: "PICKME_FLASH",
    paymentMethod: "ONLINE",
    couponCode: " save10 ",
  };

  const order = await createStandardOrder(customer, input, db);

  // Subtotal = 5000, 10% discount = 500, deliveryFee = 350 -> total = 4850
  assert.equal(order.subtotal, 5000);
  assert.equal(order.discountAmount, 500);
  assert.equal(order.deliveryFee, 350);
  assert.equal(order.totalAmount, 4850);
  assert.equal(order.couponCode, "SAVE10");
  assert.equal(order.discountPercentage, 10);

  assert.equal(createdData?.promotionId, coupon.id);
  assert.equal(createdData?.discountAmount, 500);
  assert.equal(createdData?.totalAmount, 4850);
  assert.equal(createdData?.estimatedProfit, 2100);
  assert.deepEqual(
    (createdData?.payments as { create: { amount: number } }).create.amount,
    4850,
  );
});

test("createStandardOrder rejects unknown coupon codes before creating an order", async () => {
  const cakeId = "c" + "b".repeat(24);
  let orderCreated = false;
  const tx = {
    product: {
      findMany: async () => [
        {
          id: cakeId,
          name: "Chocolate Cake",
          sellingPrice: 2500,
          estimatedCost: 1200,
          isAvailable: true,
        },
      ],
    },
    promotion: {
      findUnique: async () => null,
    },
    order: {
      create: async () => {
        orderCreated = true;
        return {};
      },
    },
  };
  const db = {
    $transaction: async (callback: (transaction: typeof tx) => Promise<unknown>) =>
      callback(tx),
  } as unknown as NonNullable<Parameters<typeof createStandardOrder>[2]>;

  await assert.rejects(
    createStandardOrder(
      customer,
      {
        items: [{ productId: cakeId, quantity: 1 }],
        deliveryArea: "Dalugama",
        deliveryAddress: "12 Sample Road",
        deliveryPhone: customer.phone!,
        deliveryDate: "2026-12-20",
        deliveryMethod: "PICKME_FLASH",
        paymentMethod: "CASH",
        couponCode: "UNKNOWN",
      },
      db,
    ),
    (error: unknown) =>
      error instanceof OrderServiceError &&
      error.statusCode === 404 &&
      error.message === "Invalid coupon code.",
  );
  assert.equal(orderCreated, false);
});

test("applyCouponToOrder and removeCouponFromOrder update unpaid orders and reject unauthorized/paid orders", async () => {
  const now = new Date("2026-12-10T12:00:00.000Z");
  const coupon = makeCoupon({ code: "SAVE20", discountValue: 20 });
  let updatedOrderData: Record<string, unknown> | undefined;
  let updatedPaymentAmount: number | undefined;

  const makeOrderDb = (orderOverrides: Record<string, unknown> = {}) => {
    const orderRecord = {
      id: "ord_1",
      orderNumber: "ORD-1001",
      customerId: customer.id,
      status: "CONFIRMED",
      subtotal: 4000,
      deliveryFee: 300,
      estimatedCost: 1800,
      payments: [{ id: "pay_1", status: "PENDING", provider: "PAYHERE" }],
      ...orderOverrides,
    };

    const tx = {
      order: {
        findUnique: async () => orderRecord,
        update: async ({ data }: { data: Record<string, unknown> }) => {
          updatedOrderData = data;
          return data;
        },
      },
      promotion: {
        findUnique: async () => coupon,
      },
      payment: {
        updateMany: async ({ data }: { data: { amount: number } }) => {
          updatedPaymentAmount = data.amount;
          return { count: 1 };
        },
      },
    };

    return {
      $transaction: async (callback: (transaction: typeof tx) => Promise<unknown>) =>
        callback(tx),
    } as unknown as NonNullable<Parameters<typeof applyCouponToOrder>[4]>;
  };

  const applied = await applyCouponToOrder(
    customer,
    "ord_1",
    "save20",
    now,
    makeOrderDb(),
  );
  assert.equal(applied.discountAmount, 800);
  assert.equal(applied.totalAmount, 3500);
  assert.equal(updatedOrderData?.promotionId, coupon.id);
  assert.equal(updatedPaymentAmount, 3500);

  const removed = await removeCouponFromOrder(customer, "ord_1", makeOrderDb());
  assert.equal(removed.discountAmount, 0);
  assert.equal(removed.totalAmount, 4300);
  assert.equal(updatedOrderData?.promotionId, null);
  assert.equal(updatedPaymentAmount, 4300);

  await assert.rejects(
    applyCouponToOrder(otherCustomer, "ord_1", "SAVE20", now, makeOrderDb()),
    (err: unknown) => err instanceof CouponServiceError && err.statusCode === 403,
  );

  await assert.rejects(
    applyCouponToOrder(
      customer,
      "ord_1",
      "SAVE20",
      now,
      makeOrderDb({ payments: [{ id: "pay_1", status: "PAID", provider: "PAYHERE" }] }),
    ),
    (err: unknown) => err instanceof CouponServiceError && err.statusCode === 409,
  );
});

test("coupon admin routes require authentication and validate endpoint enforces payload", async () => {
  assert.deepEqual(await routeRequest("GET", "/coupons/admin"), {
    status: 401,
    body: { success: false, message: "Authentication required" },
  });
  assert.deepEqual(await routeRequest("POST", "/coupons", {}), {
    status: 401,
    body: { success: false, message: "Authentication required" },
  });
  assert.deepEqual(await routeRequest("PATCH", "/coupons/c1", {}), {
    status: 401,
    body: { success: false, message: "Authentication required" },
  });
  assert.deepEqual(await routeRequest("DELETE", "/coupons/c1"), {
    status: 401,
    body: { success: false, message: "Authentication required" },
  });
  assert.deepEqual(await routeRequest("POST", "/coupons/apply/ord_1", { code: "SAVE10" }), {
    status: 401,
    body: { success: false, message: "Authentication required" },
  });

  // Public validate endpoint validates missing code with 400
  assert.deepEqual(await routeRequest("POST", "/coupons/validate", { code: "", subtotal: 1000 }), {
    status: 400,
    body: { success: false, message: "Enter a coupon code." },
  });
});
