import assert from "node:assert/strict";
import test from "node:test";
import type { Request, Response } from "express";
import { createDeliveryController } from "../src/controllers/delivery.controller.js";
import {
  confirmOrderDelivered,
  DeliveryServiceError,
  listPaidDeliveryOrders,
  parseDeliveryQuery,
} from "../src/services/delivery.service.js";
import type { AuthenticatedUser } from "../src/types/express.js";

const makeOwner = (): AuthenticatedUser => ({
  id: "owner_1",
  authId: "firebase_owner_1",
  email: "owner@hasishomemade.com",
  name: "Hasi",
  phone: "+94711561548",
  address: "Dalugama, Kelaniya",
  role: "OWNER",
  isActive: true,
  createdAt: new Date("2026-12-01T08:00:00.000Z"),
  updatedAt: new Date("2026-12-01T08:00:00.000Z"),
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

test("parseDeliveryQuery validates filters and defaults cleanly", () => {
  const defaults = parseDeliveryQuery({});
  assert.equal(defaults.deliveryStatus, "ALL");
  assert.equal(defaults.deliveryMethod, undefined);
  assert.equal(defaults.page, 1);
  assert.equal(defaults.pageSize, 25);

  const filtered = parseDeliveryQuery({
    deliveryStatus: "delivered",
    deliveryMethod: "pickme_flash",
    q: "  Dalugama  ",
    page: "2",
    pageSize: "10",
  });
  assert.equal(filtered.deliveryStatus, "DELIVERED");
  assert.equal(filtered.deliveryMethod, "PICKME_FLASH");
  assert.equal(filtered.q, "Dalugama");
  assert.equal(filtered.page, 2);
  assert.equal(filtered.pageSize, 10);

  assert.throws(
    () => parseDeliveryQuery({ deliveryStatus: "INVALID" }),
    DeliveryServiceError,
  );
  assert.throws(
    () => parseDeliveryQuery({ deliveryMethod: "DRONE" }),
    DeliveryServiceError,
  );
});

test("listPaidDeliveryOrders serializes paid orders, destination, and summary counts", async () => {
  const mockDb = {
    order: {
      findMany: () => Promise.resolve([]),
      count: () => Promise.resolve(0),
      groupBy: () => Promise.resolve([]),
    },
    async $transaction() {
      return [
        [
          {
            id: "ord_paid_1",
            orderNumber: "ORD-PAID-001",
            orderType: "STANDARD",
            status: "CONFIRMED",
            deliveryMethod: "PICKME_FLASH",
            deliveryAddress: "No. 14, Temple Road, Dalugama",
            deliveryPhone: "+94771234567",
            deliveryDate: new Date("2026-12-12T06:00:00.000Z"),
            requestedDate: new Date("2026-12-12T06:00:00.000Z"),
            deliveryNotes: "Area: Dalugama",
            pickMeTrackingUrl: null,
            confirmedAt: new Date("2026-12-10T10:00:00.000Z"),
            preparedAt: null,
            deliveredAt: null,
            createdAt: new Date("2026-12-10T09:50:00.000Z"),
            subtotal: 2500,
            deliveryFee: 250,
            discountAmount: 0,
            totalAmount: 2750,
            customer: {
              id: "cust_1",
              name: "Nethmi Perera",
              phone: "+94771234567",
              email: "nethmi@example.com",
              address: "Dalugama",
            },
            items: [
              {
                id: "item_1",
                itemName: "Fish Cutlets Pack",
                quantity: 2,
                unitPrice: 1250,
                subtotal: 2500,
                notes: null,
              },
            ],
            payments: [
              {
                id: "pay_1",
                amount: 2750,
                method: "ONLINE",
                provider: "PAYHERE",
                payherePaymentId: "32001122",
                referenceNumber: "32001122",
                paidAt: new Date("2026-12-10T10:00:00.000Z"),
              },
            ],
          },
        ],
        1,
        [
          { status: "CONFIRMED", _count: { _all: 1 } },
          { status: "DELIVERED", _count: { _all: 2 } },
        ],
        [
          { deliveryMethod: "PICKME_FLASH", _count: { _all: 2 } },
          { deliveryMethod: "PICKUP", _count: { _all: 1 } },
        ],
      ];
    },
  };

  const result = await listPaidDeliveryOrders(
    { deliveryStatus: "ALL", page: 1, pageSize: 25 },
    mockDb as never,
  );

  assert.equal(result.items.length, 1);
  assert.equal(result.items[0]?.orderNumber, "ORD-PAID-001");
  assert.equal(result.items[0]?.deliveryMethod, "PICKME_FLASH");
  assert.equal(result.items[0]?.deliveryAddress, "No. 14, Temple Road, Dalugama");
  assert.equal(result.items[0]?.paidPayment?.payherePaymentId, "32001122");
  assert.equal(result.summary.totalPaidOrders, 3);
  assert.equal(result.summary.pendingDeliveryCount, 1);
  assert.equal(result.summary.completedDeliveryCount, 2);
  assert.equal(result.summary.pickMeCount, 2);
  assert.equal(result.summary.pickupCount, 1);
});

test("confirmOrderDelivered marks paid order DELIVERED and records status history", async () => {
  let updatedTo: string | null = null;
  let historyNote: string | null = null;

  const mockDb = {
    async $transaction<T>(fn: (tx: never) => Promise<T>): Promise<T> {
      const tx = {
        order: {
          async findUnique() {
            return {
              id: "ord_paid_1",
              orderNumber: "ORD-PAID-001",
              status: "CONFIRMED",
              deliveredAt: null,
              payments: [{ id: "pay_1" }],
            };
          },
          async updateMany(args: { data: { status: string } }) {
            updatedTo = args.data.status;
            return { count: 1 };
          },
        },
        orderStatusHistory: {
          async create(args: { data: { note: string } }) {
            historyNote = args.data.note;
            return { id: "hist_1" };
          },
        },
      };
      return fn(tx as never);
    },
  };

  const result = await confirmOrderDelivered("ord_paid_1", "owner_1", mockDb as never);

  assert.equal(result.id, "ord_paid_1");
  assert.equal(result.status, "DELIVERED");
  assert.equal(result.alreadyDelivered, false);
  assert.equal(updatedTo, "DELIVERED");
  assert.equal(historyNote, "Delivery confirmed by owner.");
});

test("confirmOrderDelivered rejects unpaid orders", async () => {
  const mockDb = {
    async $transaction<T>(fn: (tx: never) => Promise<T>): Promise<T> {
      const tx = {
        order: {
          async findUnique() {
            return {
              id: "ord_unpaid",
              orderNumber: "ORD-UNPAID-1",
              status: "PENDING_REVIEW",
              deliveredAt: null,
              payments: [],
            };
          },
        },
      };
      return fn(tx as never);
    },
  };

  await assert.rejects(
    () => confirmOrderDelivered("ord_unpaid", "owner_1", mockDb as never),
    (err: unknown) =>
      err instanceof DeliveryServiceError && err.statusCode === 409,
  );
});

test("delivery controller enforces authentication and returns 200 on confirm", async () => {
  const controller = createDeliveryController({
    confirmDelivered: async (orderId) => ({
      id: String(orderId),
      orderNumber: "ORD-PAID-001",
      status: "DELIVERED",
      deliveredAt: "2026-12-11T01:00:00.000Z",
      alreadyDelivered: false,
    }),
  });

  const unauthRes = makeMockRes();
  await controller.confirmOrderDeliveredHandler(
    { params: { id: "ord_paid_1" } } as unknown as Request<{ id: string }>,
    unauthRes,
  );
  assert.equal(unauthRes.statusCode, 401);

  const okRes = makeMockRes();
  await controller.confirmOrderDeliveredHandler(
    {
      params: { id: "ord_paid_1" },
      user: makeOwner(),
    } as unknown as Request<{ id: string }>,
    okRes,
  );
  assert.equal(okRes.statusCode, 200);
  const body = okRes.body as { success: boolean; data: { status: string } };
  assert.equal(body.success, true);
  assert.equal(body.data.status, "DELIVERED");
});
