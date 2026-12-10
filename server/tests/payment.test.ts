import assert from "node:assert/strict";
import test from "node:test";
import type { Request, Response } from "express";
import type { OrderStatus, PaymentStatus } from "@prisma/client";
import { createPaymentController } from "../src/controllers/payment.controller.js";
import type {
  ApplyNotificationParams,
  ApplyNotificationResult,
  OrderForPayment,
  PaymentRecord,
} from "../src/models/payment.model.js";
import {
  createPayHereService,
  generatePayHereCheckoutHash,
  generatePayHereNotifySignature,
} from "../src/services/payhere.service.js";
import type { AuthenticatedUser } from "../src/types/express.js";
import { sanitizeMeta } from "../src/utils/logger.js";
import {
  PaymentValidationError,
  validateAdminPaymentsQuery,
  validateCreatePaymentInput,
  validatePayHereNotifyInput,
} from "../src/validators/payment.validator.js";

const TEST_MERCHANT_ID = "1239788";
const TEST_MERCHANT_SECRET = "test_sandbox_secret_123456";

const makeUser = (
  overrides: Partial<AuthenticatedUser> = {},
): AuthenticatedUser => ({
  id: "cust_1",
  authId: "firebase_cust_1",
  email: "kavindi@example.com",
  name: "Kavindi Perera",
  phone: "+94771234567",
  address: "No. 12, Galle Road, Colombo 03",
  role: "CUSTOMER",
  isActive: true,
  createdAt: new Date("2026-12-01T08:00:00.000Z"),
  updatedAt: new Date("2026-12-01T08:00:00.000Z"),
  ...overrides,
});

const makeMockRes = () => {
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return res as unknown as Response & { statusCode: number; body: unknown };
};

interface TestHarness {
  orders: Map<string, OrderForPayment>;
  payments: Map<string, PaymentRecord>;
  service: ReturnType<typeof createPayHereService>;
  controller: ReturnType<typeof createPaymentController>;
  confirmationHistoryCount: Map<string, number>;
}

const createHarness = (
  initialOrder?: Partial<OrderForPayment>,
  configOverrides?: Partial<{
    sandbox: boolean;
    backendPublicUrl: string;
  }>,
): TestHarness => {
  const orders = new Map<string, OrderForPayment>();
  const payments = new Map<string, PaymentRecord>();
  const confirmationHistoryCount = new Map<string, number>();

  const defaultOrder: OrderForPayment = {
    id: "ord_1001",
    orderNumber: "ORD-2026-1001",
    customerId: "cust_1",
    orderType: "STANDARD",
    status: "CONFIRMED",
    deliveryMethod: "PICKME_FLASH",
    deliveryAddress: "No. 12, Galle Road, Colombo 03",
    deliveryPhone: "+94771234567",
    deliveryDate: null,
    deliveryFee: 350,
    subtotal: 2500,
    discountAmount: 0,
    totalAmount: 2850,
    confirmedAt: new Date("2026-12-01T00:00:00.000Z"),
    customer: {
      id: "cust_1",
      name: "Kavindi Perera",
      email: "kavindi@example.com",
      phone: "+94771234567",
      address: "No. 12, Galle Road, Colombo 03",
    },
    items: [
      {
        id: "item_1",
        productId: "prod_1",
        itemName: "Chocolate Fudge Cake (1kg)",
        quantity: 1,
        unitPrice: 2500,
        subtotal: 2500,
      },
    ],
    payments: [],
    ...initialOrder,
  };

  orders.set(defaultOrder.id, defaultOrder);
  for (const existing of defaultOrder.payments) {
    payments.set(existing.id, existing);
  }

  let seq = 1;

  const syncOrderPayments = (orderId: string) => {
    const order = orders.get(orderId);
    if (!order) return;
    order.payments = Array.from(payments.values())
      .filter((p) => p.orderId === orderId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  };

  const service = createPayHereService({
    config: {
      merchantId: TEST_MERCHANT_ID,
      merchantSecret: TEST_MERCHANT_SECRET,
      sandbox: configOverrides?.sandbox ?? true,
      frontendUrl: "http://localhost:3000",
      backendPublicUrl:
        configOverrides?.backendPublicUrl ?? "https://sandbox-tunnel.example.com",
      port: 5050,
    },
    findOrderById: async (orderId: string) => {
      syncOrderPayments(orderId);
      return orders.get(orderId) ?? null;
    },
    findOrdersByCustomerId: async (customerId: string) => {
      return Array.from(orders.values()).filter(
        (order) => order.customerId === customerId,
      );
    },
    createOrReusePendingPayment: async (params) => {
      const existingPending = Array.from(payments.values()).find(
        (p) =>
          p.orderId === params.orderId &&
          p.provider === "PAYHERE" &&
          p.status === "PENDING" &&
          p.amount === params.amount,
      );
      if (existingPending) return existingPending;

      const now = new Date();
      const record: PaymentRecord = {
        id: `pay_${seq++}`,
        orderId: params.orderId,
        provider: "PAYHERE",
        payherePaymentId: null,
        amount: params.amount,
        currency: params.currency,
        method: "ONLINE",
        status: "PENDING",
        statusCode: null,
        statusMessage: null,
        referenceNumber: null,
        paidAt: null,
        notes: "PayHere checkout session initialized",
        createdAt: now,
        updatedAt: now,
      };
      payments.set(record.id, record);
      syncOrderPayments(params.orderId);
      return record;
    },
    applyNotification: async (
      params: ApplyNotificationParams,
    ): Promise<ApplyNotificationResult> => {
      const existingByPayHereId = Array.from(payments.values()).find(
        (p) => p.payherePaymentId === params.payherePaymentId,
      );

      if (existingByPayHereId) {
        if (
          existingByPayHereId.status === params.status ||
          (existingByPayHereId.status === "PAID" && params.status !== "REFUNDED")
        ) {
          return {
            payment: existingByPayHereId,
            idempotent: true,
            orderConfirmed: false,
          };
        }
      }

      const existingPaidOrderPayment = Array.from(payments.values()).find(
        (p) => p.orderId === params.orderId && p.status === "PAID",
      );

      if (existingPaidOrderPayment && params.status !== "REFUNDED") {
        return {
          payment: existingPaidOrderPayment,
          idempotent: true,
          orderConfirmed: false,
        };
      }

      let target =
        existingByPayHereId ??
        (params.customPaymentId
          ? payments.get(params.customPaymentId)
          : undefined) ??
        Array.from(payments.values()).find(
          (p) =>
            p.orderId === params.orderId &&
            p.provider === "PAYHERE" &&
            p.status === "PENDING",
        );

      const now = new Date();
      if (!target) {
        target = {
          id: `pay_${seq++}`,
          orderId: params.orderId,
          provider: "PAYHERE",
          payherePaymentId: params.payherePaymentId,
          amount: params.amount,
          currency: params.currency,
          method: "ONLINE",
          status: params.status,
          statusCode: params.statusCode,
          statusMessage: params.statusMessage,
          referenceNumber: params.payherePaymentId,
          paidAt: params.status === "PAID" ? now : null,
          notes: `PayHere ${params.paymentMethodLabel ?? "ONLINE"}`,
          createdAt: now,
          updatedAt: now,
        };
      } else {
        target = {
          ...target,
          payherePaymentId: params.payherePaymentId,
          referenceNumber: params.payherePaymentId,
          amount: params.amount,
          currency: params.currency,
          status: params.status,
          statusCode: params.statusCode,
          statusMessage: params.statusMessage,
          paidAt:
            params.status === "PAID" || params.status === "PARTIAL"
              ? (target.paidAt ?? now)
              : target.paidAt,
          updatedAt: now,
        };
      }

      payments.set(target.id, target);
      syncOrderPayments(params.orderId);

      let orderConfirmed = false;
      const order = orders.get(params.orderId);
      if (
        order &&
        (params.status === "PAID" || params.status === "PARTIAL") &&
        (order.status === "PENDING_REVIEW" || order.status === "QUOTED")
      ) {
        order.status = "CONFIRMED";
        order.confirmedAt = order.confirmedAt ?? now;
        confirmationHistoryCount.set(
          order.id,
          (confirmationHistoryCount.get(order.id) ?? 0) + 1,
        );
        orderConfirmed = true;
      }

      return {
        payment: target,
        idempotent: false,
        orderConfirmed,
      };
    },
  });

  const controller = createPaymentController(service);
  return { orders, payments, service, controller, confirmationHistoryCount };
};

const buildSignedNotifyBody = (overrides: Record<string, string> = {}) => {
  const base = {
    merchant_id: TEST_MERCHANT_ID,
    order_id: "ord_1001",
    payment_id: "320025123456",
    payhere_amount: "2850.00",
    payhere_currency: "LKR",
    status_code: "2",
    method: "VISA",
    status_message: "Successfully received the payment",
    ...overrides,
  };

  const md5sig =
    overrides.md5sig ??
    generatePayHereNotifySignature({
      merchantId: base.merchant_id,
      orderId: base.order_id,
      payhereAmount: base.payhere_amount,
      payhereCurrency: base.payhere_currency,
      statusCode: base.status_code,
      merchantSecret: TEST_MERCHANT_SECRET,
    });

  return {
    ...base,
    md5sig,
  };
};

test("1. Successful sandbox payment creates signed payload and marks order PAID on verified notify", async () => {
  const { orders, controller } = createHarness();
  const customer = makeUser();

  const createReq = {
    user: customer,
    body: { orderId: "ord_1001", city: "Colombo" },
  } as unknown as Request;
  const createRes = makeMockRes();

  await controller.createPayment(createReq, createRes);
  assert.equal(createRes.statusCode, 200);

  const createBody = createRes.body as {
    success: boolean;
    data: {
      paymentId: string;
      orderId: string;
      paymentPayload: Record<string, unknown>;
    };
  };
  assert.equal(createBody.success, true);
  assert.equal(createBody.data.paymentPayload.sandbox, true);
  assert.equal(createBody.data.paymentPayload.amount, "2850.00");
  assert.equal(createBody.data.paymentPayload.currency, "LKR");
  assert.equal(
    createBody.data.paymentPayload.notify_url,
    "https://sandbox-tunnel.example.com/api/payments/notify",
  );
  assert.equal("merchant_secret" in createBody.data.paymentPayload, false);

  const expectedHash = generatePayHereCheckoutHash({
    merchantId: TEST_MERCHANT_ID,
    orderId: "ord_1001",
    amount: 2850,
    currency: "LKR",
    merchantSecret: TEST_MERCHANT_SECRET,
  });
  assert.equal(createBody.data.paymentPayload.hash, expectedHash);

  const notifyReq = {
    body: buildSignedNotifyBody({ custom_1: createBody.data.paymentId }),
  } as unknown as Request;
  const notifyRes = makeMockRes();

  await controller.handlePayHereNotify(notifyReq, notifyRes);
  assert.equal(notifyRes.statusCode, 200);
  const notifyData = (notifyRes.body as { data: { status: PaymentStatus; orderConfirmed: boolean } }).data;
  assert.equal(notifyData.status, "PAID");
  assert.equal(notifyData.orderConfirmed, false);
  assert.equal(orders.get("ord_1001")?.status, "CONFIRMED");

  const statusReq = {
    user: customer,
    params: { orderId: "ord_1001" },
  } as unknown as Request;
  const statusRes = makeMockRes();
  await controller.getPaymentStatus(statusReq, statusRes);
  assert.equal(statusRes.statusCode, 200);
  const statusData = (
    statusRes.body as {
      data: { paymentStatus: PaymentStatus; hasPaid: boolean; payment: { payherePaymentId: string } };
    }
  ).data;
  assert.equal(statusData.paymentStatus, "PAID");
  assert.equal(statusData.hasPaid, true);
  assert.equal(statusData.payment.payherePaymentId, "320025123456");
});

test("payment session cannot be created until the owner confirms the order", async () => {
  const { controller, payments } = createHarness({ status: "PENDING_REVIEW", confirmedAt: null });
  const response = makeMockRes();

  await controller.createPayment(
    { user: makeUser(), body: { orderId: "ord_1001" } } as unknown as Request,
    response,
  );

  assert.equal(response.statusCode, 409);
  assert.equal(
    (response.body as { message: string }).message,
    "Payment is available after Hasi confirms your order.",
  );
  assert.equal(payments.size, 0);
});

test("2. Failed payment (-2) records FAILED without confirming the order", async () => {
  const { orders, controller } = createHarness();
  const customer = makeUser();

  await controller.createPayment(
    { user: customer, body: { orderId: "ord_1001" } } as unknown as Request,
    makeMockRes(),
  );

  const notifyRes = makeMockRes();
  await controller.handlePayHereNotify(
    {
      body: buildSignedNotifyBody({
        status_code: "-2",
        status_message: "Insufficient funds",
      }),
    } as unknown as Request,
    notifyRes,
  );

  assert.equal(notifyRes.statusCode, 200);
  assert.equal(
    (notifyRes.body as { data: { status: PaymentStatus } }).data.status,
    "FAILED",
  );
  assert.equal(orders.get("ord_1001")?.status, "CONFIRMED");
});

test("3. Cancelled checkout (-1) records CANCELLED without confirming the order", async () => {
  const { orders, controller } = createHarness();
  const customer = makeUser();

  await controller.createPayment(
    { user: customer, body: { orderId: "ord_1001" } } as unknown as Request,
    makeMockRes(),
  );

  const notifyRes = makeMockRes();
  await controller.handlePayHereNotify(
    {
      body: buildSignedNotifyBody({
        status_code: "-1",
        status_message: "Payment cancelled by customer",
      }),
    } as unknown as Request,
    notifyRes,
  );

  assert.equal(notifyRes.statusCode, 200);
  assert.equal(
    (notifyRes.body as { data: { status: PaymentStatus } }).data.status,
    "CANCELLED",
  );
  assert.equal(orders.get("ord_1001")?.status, "CONFIRMED");
});

test("4. Invalid payment signature (md5sig) is rejected with 400 and does not mark PAID", async () => {
  const { payments, orders, controller } = createHarness();
  const customer = makeUser();

  await controller.createPayment(
    { user: customer, body: { orderId: "ord_1001" } } as unknown as Request,
    makeMockRes(),
  );

  const notifyRes = makeMockRes();
  await controller.handlePayHereNotify(
    {
      body: buildSignedNotifyBody({
        md5sig: "0123456789ABCDEF0123456789ABCDEF",
      }),
    } as unknown as Request,
    notifyRes,
  );

  assert.equal(notifyRes.statusCode, 400);
  assert.equal(
    (notifyRes.body as { message: string }).message,
    "Invalid payment signature",
  );
  assert.equal(orders.get("ord_1001")?.status, "CONFIRMED");
  assert.equal(Array.from(payments.values())[0]?.status, "PENDING");
});

test("5. Incorrect payment amount is rejected with 400 even with valid signature", async () => {
  const { orders, controller } = createHarness();
  const customer = makeUser();

  await controller.createPayment(
    { user: customer, body: { orderId: "ord_1001" } } as unknown as Request,
    makeMockRes(),
  );

  const notifyRes = makeMockRes();
  await controller.handlePayHereNotify(
    {
      body: buildSignedNotifyBody({
        payhere_amount: "100.00",
      }),
    } as unknown as Request,
    notifyRes,
  );

  assert.equal(notifyRes.statusCode, 400);
  assert.equal(
    (notifyRes.body as { message: string }).message,
    "Payment amount mismatch",
  );
  assert.equal(orders.get("ord_1001")?.status, "CONFIRMED");
});

test("6. Incorrect merchant ID is rejected with 400", async () => {
  const { orders, controller } = createHarness();

  const notifyRes = makeMockRes();
  await controller.handlePayHereNotify(
    {
      body: buildSignedNotifyBody({
        merchant_id: "9999999",
      }),
    } as unknown as Request,
    notifyRes,
  );

  assert.equal(notifyRes.statusCode, 400);
  assert.equal(
    (notifyRes.body as { message: string }).message,
    "Invalid merchant_id",
  );
  assert.equal(orders.get("ord_1001")?.status, "CONFIRMED");
});

test("7. Duplicate notification is handled idempotently without duplicate confirmation", async () => {
  const { controller, confirmationHistoryCount } = createHarness();
  const customer = makeUser();

  await controller.createPayment(
    { user: customer, body: { orderId: "ord_1001" } } as unknown as Request,
    makeMockRes(),
  );

  const firstRes = makeMockRes();
  await controller.handlePayHereNotify(
    { body: buildSignedNotifyBody() } as unknown as Request,
    firstRes,
  );
  assert.equal(firstRes.statusCode, 200);
  assert.equal(
    (firstRes.body as { data: { idempotent: boolean } }).data.idempotent,
    false,
  );

  const duplicateRes = makeMockRes();
  await controller.handlePayHereNotify(
    { body: buildSignedNotifyBody() } as unknown as Request,
    duplicateRes,
  );
  assert.equal(duplicateRes.statusCode, 200);
  assert.equal(
    (duplicateRes.body as { data: { idempotent: boolean; status: PaymentStatus } }).data.idempotent,
    true,
  );
  assert.equal(
    (duplicateRes.body as { data: { status: PaymentStatus } }).data.status,
    "PAID",
  );
  assert.equal(confirmationHistoryCount.get("ord_1001") ?? 0, 0);
});

test("8. Unknown order ID returns 404 across create, notify, and status", async () => {
  const { controller } = createHarness();
  const customer = makeUser();

  const createRes = makeMockRes();
  await controller.createPayment(
    { user: customer, body: { orderId: "ord_missing" } } as unknown as Request,
    createRes,
  );
  assert.equal(createRes.statusCode, 404);

  const notifyRes = makeMockRes();
  await controller.handlePayHereNotify(
    {
      body: buildSignedNotifyBody({ order_id: "ord_missing" }),
    } as unknown as Request,
    notifyRes,
  );
  assert.equal(notifyRes.statusCode, 404);

  const statusRes = makeMockRes();
  await controller.getPaymentStatus(
    { user: customer, params: { orderId: "ord_missing" } } as unknown as Request,
    statusRes,
  );
  assert.equal(statusRes.statusCode, 404);
});

test("9. Unauthorized order access returns 403 for another customer and 401 when unauthenticated", async () => {
  const { controller } = createHarness();
  const otherCustomer = makeUser({ id: "cust_other", authId: "firebase_other" });
  const owner = makeUser({ id: "owner_1", role: "OWNER" });

  const unauthCreateRes = makeMockRes();
  await controller.createPayment(
    { body: { orderId: "ord_1001" } } as unknown as Request,
    unauthCreateRes,
  );
  assert.equal(unauthCreateRes.statusCode, 401);

  const unauthStatusRes = makeMockRes();
  await controller.getPaymentStatus(
    { params: { orderId: "ord_1001" } } as unknown as Request,
    unauthStatusRes,
  );
  assert.equal(unauthStatusRes.statusCode, 401);

  const forbiddenCreateRes = makeMockRes();
  await controller.createPayment(
    { user: otherCustomer, body: { orderId: "ord_1001" } } as unknown as Request,
    forbiddenCreateRes,
  );
  assert.equal(forbiddenCreateRes.statusCode, 403);

  const forbiddenStatusRes = makeMockRes();
  await controller.getPaymentStatus(
    { user: otherCustomer, params: { orderId: "ord_1001" } } as unknown as Request,
    forbiddenStatusRes,
  );
  assert.equal(forbiddenStatusRes.statusCode, 403);

  const ownerStatusRes = makeMockRes();
  await controller.getPaymentStatus(
    { user: owner, params: { orderId: "ord_1001" } } as unknown as Request,
    ownerStatusRes,
  );
  assert.equal(ownerStatusRes.statusCode, 200);
});

test("10. Payment notification arriving before frontend callback immediately reflects PAID and blocks duplicate sessions", async () => {
  const { controller } = createHarness();
  const customer = makeUser();

  // Backend notification arrives first
  const notifyRes = makeMockRes();
  await controller.handlePayHereNotify(
    { body: buildSignedNotifyBody() } as unknown as Request,
    notifyRes,
  );
  assert.equal(notifyRes.statusCode, 200);

  // Frontend status check immediately observes PAID
  const statusRes = makeMockRes();
  await controller.getPaymentStatus(
    { user: customer, params: { orderId: "ord_1001" } } as unknown as Request,
    statusRes,
  );
  assert.equal(statusRes.statusCode, 200);
  assert.equal(
    (statusRes.body as { data: { paymentStatus: PaymentStatus; hasPaid: boolean } }).data.paymentStatus,
    "PAID",
  );
  assert.equal(
    (statusRes.body as { data: { hasPaid: boolean } }).data.hasPaid,
    true,
  );

  // Attempting to create another payment session for already paid order is rejected
  const duplicateCreateRes = makeMockRes();
  await controller.createPayment(
    { user: customer, body: { orderId: "ord_1001" } } as unknown as Request,
    duplicateCreateRes,
  );
  assert.equal(duplicateCreateRes.statusCode, 409);
});

test("11. Frontend callback arriving before payment notification sees PENDING until backend notify verifies md5sig", async () => {
  const { controller } = createHarness();
  const customer = makeUser();

  await controller.createPayment(
    { user: customer, body: { orderId: "ord_1001" } } as unknown as Request,
    makeMockRes(),
  );

  // Frontend onCompleted polls status before PayHere server-to-server notify arrives
  const preNotifyStatusRes = makeMockRes();
  await controller.getPaymentStatus(
    { user: customer, params: { orderId: "ord_1001" } } as unknown as Request,
    preNotifyStatusRes,
  );
  assert.equal(preNotifyStatusRes.statusCode, 200);
  assert.equal(
    (preNotifyStatusRes.body as { data: { paymentStatus: PaymentStatus; hasPaid: boolean } }).data.paymentStatus,
    "PENDING",
  );
  assert.equal(
    (preNotifyStatusRes.body as { data: { hasPaid: boolean } }).data.hasPaid,
    false,
  );

  // Backend notify arrives later
  const notifyRes = makeMockRes();
  await controller.handlePayHereNotify(
    { body: buildSignedNotifyBody() } as unknown as Request,
    notifyRes,
  );
  assert.equal(notifyRes.statusCode, 200);

  // Next poll observes PAID
  const postNotifyStatusRes = makeMockRes();
  await controller.getPaymentStatus(
    { user: customer, params: { orderId: "ord_1001" } } as unknown as Request,
    postNotifyStatusRes,
  );
  assert.equal(postNotifyStatusRes.statusCode, 200);
  assert.equal(
    (postNotifyStatusRes.body as { data: { paymentStatus: PaymentStatus; hasPaid: boolean } }).data.paymentStatus,
    "PAID",
  );
  assert.equal(
    (postNotifyStatusRes.body as { data: { hasPaid: boolean } }).data.hasPaid,
    true,
  );
});

test("Validators ignore/reject malformed inputs and logger redacts secrets", () => {
  assert.throws(() => validateCreatePaymentInput({ orderId: "   " }));
  assert.throws(() =>
    validateCreatePaymentInput({ orderId: "ord_1", email: "not-an-email" }),
  );
  assert.throws(() =>
    validatePayHereNotifyInput({
      merchant_id: TEST_MERCHANT_ID,
      order_id: "ord_1",
      payment_id: "123",
      payhere_amount: "-10.00",
      payhere_currency: "LKR",
      status_code: "2",
      md5sig: "0123456789ABCDEF0123456789ABCDEF",
    }),
  );

  const sanitized = sanitizeMeta({
    merchant_secret: TEST_MERCHANT_SECRET,
    md5sig: "0123456789ABCDEF0123456789ABCDEF",
    orderId: "ord_1001",
  }) as Record<string, unknown>;
  assert.equal(sanitized.merchant_secret, "[REDACTED]");
  assert.equal(sanitized.md5sig, "0123...CDEF");
  assert.equal(sanitized.orderId, "ord_1001");
});

test("Sandbox demo order endpoint creates a DB-backed order for authenticated user", async () => {
  const customer = makeUser();
  const service = createPayHereService({
    config: {
      merchantId: TEST_MERCHANT_ID,
      merchantSecret: TEST_MERCHANT_SECRET,
      sandbox: true,
      frontendUrl: "http://localhost:3000",
      backendPublicUrl: "",
      port: 5050,
    },
    findOrderById: async () => null,
    findOrdersByCustomerId: async () => [],
    createOrReusePendingPayment: async () => {
      throw new Error("not used");
    },
    applyNotification: async () => {
      throw new Error("not used");
    },
    createDemoOrder: async (input) => ({
      id: "ord_demo_1",
      orderNumber: "ORD-DEMO-123456",
      customerId: input.id,
      orderType: "STANDARD",
      status: "PENDING_REVIEW",
      deliveryMethod: "PICKME_FLASH",
      deliveryAddress: input.address,
      deliveryPhone: input.phone,
      deliveryDate: null,
      deliveryFee: 350,
      subtotal: 3400,
      discountAmount: 0,
      totalAmount: 3750,
      confirmedAt: null,
      customer: {
        id: input.id,
        name: customer.name,
        email: customer.email,
        phone: input.phone,
        address: input.address,
      },
      items: [
        {
          id: "di_1",
          productId: "p_1",
          itemName: "Signature Chocolate Fudge Cake (1kg)",
          quantity: 1,
          unitPrice: 2500,
          subtotal: 2500,
        },
        {
          id: "di_2",
          productId: "p_2",
          itemName: "Classic Vanilla Butter Cupcakes",
          quantity: 2,
          unitPrice: 450,
          subtotal: 900,
        },
      ],
      payments: [],
    }),
  });
  const controller = createPaymentController(service);

  const unauthRes = makeMockRes();
  await controller.createDemoOrder({} as unknown as Request, unauthRes);
  assert.equal(unauthRes.statusCode, 401);

  const authRes = makeMockRes();
  await controller.createDemoOrder(
    { user: customer } as unknown as Request,
    authRes,
  );
  assert.equal(authRes.statusCode, 201);
  const body = authRes.body as {
    success: boolean;
    data: { orderId: string; totalAmount: number; itemCount: number };
  };
  assert.equal(body.success, true);
  assert.equal(body.data.orderId, "ord_demo_1");
  assert.equal(body.data.totalAmount, 3750);
  assert.equal(body.data.itemCount, 3);
});

test("Admin payments endpoint enforces OWNER role, validates query params, and returns payment records", async () => {
  const customer = makeUser({ id: "cust_1", role: "CUSTOMER" });
  const owner = makeUser({ id: "owner_1", role: "OWNER" });
  let capturedQuery: Record<string, unknown> | undefined;

  const service = createPayHereService({
    config: {
      merchantId: TEST_MERCHANT_ID,
      merchantSecret: TEST_MERCHANT_SECRET,
      sandbox: true,
      frontendUrl: "http://localhost:3000",
      backendPublicUrl: "",
      port: 5050,
    },
    findOrderById: async () => null,
    findOrdersByCustomerId: async () => [],
    createOrReusePendingPayment: async () => {
      throw new Error("not used");
    },
    applyNotification: async () => {
      throw new Error("not used");
    },
    listAdminPayments: async (query) => {
      capturedQuery = { ...query };
      return {
        items: [
          {
            id: "pay_101",
            orderId: "ord_1001",
            provider: "PAYHERE",
            payherePaymentId: "320025123456",
            amount: 2850,
            currency: "LKR",
            method: "ONLINE",
            status: "PAID",
            statusCode: 2,
            statusMessage: "Successfully received the payment",
            referenceNumber: "320025123456",
            paidAt: new Date("2026-12-09T10:15:00.000Z"),
            notes: "PayHere VISA | status_code=2",
            createdAt: new Date("2026-12-09T10:14:00.000Z"),
            updatedAt: new Date("2026-12-09T10:15:00.000Z"),
            order: {
              id: "ord_1001",
              orderNumber: "ORD-2026-1001",
              orderType: "STANDARD",
              status: "CONFIRMED",
              deliveryMethod: "PICKME_FLASH",
              subtotal: 2500,
              deliveryFee: 350,
              discountAmount: 0,
              totalAmount: 2850,
              customer: {
                id: "cust_1",
                name: "Kavindi Perera",
                email: "kavindi@example.com",
                phone: "+94771234567",
              },
              items: [
                {
                  id: "item_1",
                  itemName: "Chocolate Fudge Cake (1kg)",
                  quantity: 1,
                  unitPrice: 2500,
                  subtotal: 2500,
                },
              ],
            },
          },
        ],
        summary: {
          totalPayments: 1,
          paidCount: 1,
          pendingCount: 0,
          failedCount: 0,
          cancelledCount: 0,
          refundedCount: 0,
          partialCount: 0,
          totalPaidAmount: 2850,
          totalPendingAmount: 0,
        },
        pagination: {
          page: query.page ?? 1,
          pageSize: query.pageSize ?? 25,
          totalItems: 1,
          totalPages: 1,
        },
      };
    },
  });

  const controller = createPaymentController(service);

  const unauthRes = makeMockRes();
  await controller.listAdminPayments({ query: {} } as unknown as Request, unauthRes);
  assert.equal(unauthRes.statusCode, 401);

  const forbiddenRes = makeMockRes();
  await controller.listAdminPayments(
    { user: customer, query: {} } as unknown as Request,
    forbiddenRes,
  );
  assert.equal(forbiddenRes.statusCode, 403);

  const invalidRes = makeMockRes();
  await controller.listAdminPayments(
    { user: owner, query: { status: "UNKNOWN" } } as unknown as Request,
    invalidRes,
  );
  assert.equal(invalidRes.statusCode, 400);

  const ownerRes = makeMockRes();
  await controller.listAdminPayments(
    {
      user: owner,
      query: { status: "PAID", method: "ONLINE", q: "ORD-2026", page: "2", pageSize: "10" },
    } as unknown as Request,
    ownerRes,
  );
  assert.equal(ownerRes.statusCode, 200);
  assert.deepEqual(capturedQuery, {
    status: "PAID",
    method: "ONLINE",
    q: "ORD-2026",
    page: 2,
    pageSize: 10,
  });

  const body = ownerRes.body as {
    success: boolean;
    data: {
      items: { id: string; status: PaymentStatus; order: { orderNumber: string } }[];
      summary: { totalPaidAmount: number; paidCount: number };
      pagination: { page: number; pageSize: number };
    };
  };
  assert.equal(body.success, true);
  assert.equal(body.data.items.length, 1);
  assert.equal(body.data.items[0]?.order.orderNumber, "ORD-2026-1001");
  assert.equal(body.data.summary.totalPaidAmount, 2850);
  assert.equal(body.data.pagination.page, 2);

  assert.throws(
    () => validateAdminPaymentsQuery({ method: "CRYPTO" }),
    PaymentValidationError,
  );
  assert.deepEqual(validateAdminPaymentsQuery({ status: "ALL", method: "ALL" }), {
    status: undefined,
    method: undefined,
    q: undefined,
    page: 1,
    pageSize: 25,
  });
});

test("Client confirmation bypasses local webhook wait and marks pending payment PAID when BACKEND_PUBLIC_URL is empty", async () => {
  const { orders, controller } = createHarness(
    {
      id: "ord_demo_local",
      orderNumber: "ORD-DEMO-999111",
      status: "PENDING_REVIEW",
      confirmedAt: null,
    },
    { sandbox: true, backendPublicUrl: "" },
  );
  const customer = makeUser();

  const createRes = makeMockRes();
  await controller.createPayment(
    { user: customer, body: { orderId: "ord_demo_local" } } as unknown as Request,
    createRes,
  );
  assert.equal(createRes.statusCode, 200);
  const paymentId = (createRes.body as { data: { paymentId: string } }).data.paymentId;

  const confirmRes = makeMockRes();
  await controller.confirmClientPayment(
    {
      user: customer,
      body: { orderId: "ord_demo_local", paymentId },
    } as unknown as Request,
    confirmRes,
  );
  assert.equal(confirmRes.statusCode, 200);
  const confirmData = (
    confirmRes.body as {
      data: {
        paymentStatus: PaymentStatus;
        hasPaid: boolean;
        orderStatus: OrderStatus;
        notifyUrlConfigured: boolean;
        payment: { payherePaymentId: string };
      };
    }
  ).data;
  assert.equal(confirmData.paymentStatus, "PAID");
  assert.equal(confirmData.hasPaid, true);
  assert.equal(confirmData.orderStatus, "CONFIRMED");
  assert.equal(confirmData.notifyUrlConfigured, false);
  assert.match(confirmData.payment.payherePaymentId, /^PH-CONFIRMED-/);
  assert.equal(orders.get("ord_demo_local")?.status, "CONFIRMED");

  // Idempotent repeat call remains PAID
  const repeatRes = makeMockRes();
  await controller.confirmClientPayment(
    {
      user: customer,
      body: { orderId: "ord_demo_local", paymentId },
    } as unknown as Request,
    repeatRes,
  );
  assert.equal(repeatRes.statusCode, 200);
  assert.equal(
    (repeatRes.body as { data: { paymentStatus: PaymentStatus; hasPaid: boolean } }).data.paymentStatus,
    "PAID",
  );
});

test("Client confirmation enforces auth, pending session check, and live-mode webhook protection", async () => {
  const customer = makeUser();
  const otherCustomer = makeUser({ id: "cust_other", authId: "firebase_other" });

  // Unauthenticated -> 401
  const { controller: localController } = createHarness(undefined, {
    sandbox: true,
    backendPublicUrl: "",
  });
  const unauthRes = makeMockRes();
  await localController.confirmClientPayment(
    { body: { orderId: "ord_1001" } } as unknown as Request,
    unauthRes,
  );
  assert.equal(unauthRes.statusCode, 401);

  // Other customer -> 403
  const forbiddenRes = makeMockRes();
  await localController.confirmClientPayment(
    { user: otherCustomer, body: { orderId: "ord_1001" } } as unknown as Request,
    forbiddenRes,
  );
  assert.equal(forbiddenRes.statusCode, 403);

  // No pending payment -> 409
  const noSessionRes = makeMockRes();
  await localController.confirmClientPayment(
    { user: customer, body: { orderId: "ord_1001" } } as unknown as Request,
    noSessionRes,
  );
  assert.equal(noSessionRes.statusCode, 409);

  // Live production with webhook configured -> 403
  const { controller: liveController } = createHarness(undefined, {
    sandbox: false,
    backendPublicUrl: "https://api.example.com",
  });
  const liveRes = makeMockRes();
  await liveController.confirmClientPayment(
    { user: customer, body: { orderId: "ord_1001" } } as unknown as Request,
    liveRes,
  );
  assert.equal(liveRes.statusCode, 403);
});

test("Custom order two-stage payment: 50% advance confirms order as PARTIAL, remaining 50% completes as PAID", async () => {
  const { orders, controller } = createHarness(
    {
      id: "ord_custom_1",
      orderNumber: "CUS-2026-0001",
      orderType: "CUSTOM",
      status: "QUOTED",
      confirmedAt: null,
      customDescription: "Two-tier vanilla floral birthday cake",
      subtotal: 9500,
      deliveryFee: 500,
      totalAmount: 10000,
      quotation: {
        id: "quo_1",
        quotationNumber: "QUO-0001",
        status: "ACCEPTED",
        totalQuotedPrice: 10000,
      },
      items: [
        {
          id: "item_c1",
          productId: null,
          itemName: "Customized food order",
          quantity: 1,
          unitPrice: 0,
          subtotal: 0,
        },
      ],
    },
    { sandbox: true, backendPublicUrl: "" },
  );
  const customer = makeUser();

  // Stage 1: 50% advance payment session (LKR 5,000.00)
  const advanceSessionRes = makeMockRes();
  await controller.createPayment(
    { user: customer, body: { orderId: "ord_custom_1", city: "Kelaniya" } } as unknown as Request,
    advanceSessionRes,
  );
  assert.equal(advanceSessionRes.statusCode, 200);
  const advanceSession = (advanceSessionRes.body as {
    data: { paymentId: string; paymentPayload: { amount: string } };
  }).data;
  assert.equal(advanceSession.paymentPayload.amount, "5000.00");

  // Confirm 50% advance
  const advanceConfirmRes = makeMockRes();
  await controller.confirmClientPayment(
    {
      user: customer,
      body: { orderId: "ord_custom_1", paymentId: advanceSession.paymentId },
    } as unknown as Request,
    advanceConfirmRes,
  );
  assert.equal(advanceConfirmRes.statusCode, 200);
  const advanceStatus = (advanceConfirmRes.body as {
    data: {
      orderStatus: OrderStatus;
      paymentStatus: PaymentStatus;
      hasPaid: boolean;
      paidAmount: number;
      remainingAmount: number;
      amountDue: number;
      paymentStage: string;
      canPay: boolean;
    };
  }).data;
  assert.equal(advanceStatus.orderStatus, "CONFIRMED");
  assert.equal(advanceStatus.paymentStatus, "PARTIAL");
  assert.equal(advanceStatus.hasPaid, false);
  assert.equal(advanceStatus.paidAmount, 5000);
  assert.equal(advanceStatus.remainingAmount, 5000);
  assert.equal(advanceStatus.amountDue, 5000);
  assert.equal(advanceStatus.paymentStage, "ADVANCE_PAID");
  assert.equal(advanceStatus.canPay, true);
  assert.equal(orders.get("ord_custom_1")?.status, "CONFIRMED");

  // Stage 2: Remaining 50% balance payment session (LKR 5,000.00)
  const balanceSessionRes = makeMockRes();
  await controller.createPayment(
    { user: customer, body: { orderId: "ord_custom_1", city: "Kelaniya" } } as unknown as Request,
    balanceSessionRes,
  );
  assert.equal(balanceSessionRes.statusCode, 200);
  const balanceSession = (balanceSessionRes.body as {
    data: { paymentId: string; paymentPayload: { amount: string } };
  }).data;
  assert.equal(balanceSession.paymentPayload.amount, "5000.00");
  assert.notEqual(balanceSession.paymentId, advanceSession.paymentId);

  // Confirm remaining balance
  const balanceConfirmRes = makeMockRes();
  await controller.confirmClientPayment(
    {
      user: customer,
      body: { orderId: "ord_custom_1", paymentId: balanceSession.paymentId },
    } as unknown as Request,
    balanceConfirmRes,
  );
  assert.equal(balanceConfirmRes.statusCode, 200);
  const fullStatus = (balanceConfirmRes.body as {
    data: {
      paymentStatus: PaymentStatus;
      hasPaid: boolean;
      paidAmount: number;
      remainingAmount: number;
      amountDue: number;
      paymentStage: string;
      canPay: boolean;
    };
  }).data;
  assert.equal(fullStatus.paymentStatus, "PAID");
  assert.equal(fullStatus.hasPaid, true);
  assert.equal(fullStatus.paidAmount, 10000);
  assert.equal(fullStatus.remainingAmount, 0);
  assert.equal(fullStatus.amountDue, 0);
  assert.equal(fullStatus.paymentStage, "FULLY_PAID");
  assert.equal(fullStatus.canPay, false);
});

test("Custom order rejects checkout until the quotation is accepted", async () => {
  const { controller } = createHarness({
    id: "ord_custom_unaccepted",
    orderNumber: "CUS-2026-0002",
    orderType: "CUSTOM",
    status: "QUOTED",
    confirmedAt: null,
    totalAmount: 6000,
    quotation: {
      id: "quo_2",
      quotationNumber: "QUO-0002",
      status: "SENT",
      totalQuotedPrice: 6000,
    },
  });

  const res = makeMockRes();
  await controller.createPayment(
    { user: makeUser(), body: { orderId: "ord_custom_unaccepted" } } as unknown as Request,
    res,
  );
  assert.equal(res.statusCode, 409);
  assert.equal(
    (res.body as { message: string }).message,
    "Please accept the custom quotation before proceeding to checkout.",
  );
});
