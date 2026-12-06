import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { Prisma } from "@prisma/client";
import {
  getOrderDetails,
  InvalidOrderRequest,
  listOrders,
} from "../src/services/order.service.js";

const orderId = "c" + "a".repeat(24);
const createdAt = new Date("2026-12-04T08:00:00.000Z");
const amount = (value: string) => new Prisma.Decimal(value);

const order = {
  id: orderId,
  orderNumber: "HHM-101",
  orderType: "STANDARD",
  status: "PENDING_REVIEW",
  customer: { name: "Sample Customer" },
  requestedDate: null,
  deliveryDate: null,
  deliveryMethod: "PICKME_FLASH",
  totalAmount: amount("12345678.90"),
  createdAt,
  payments: [
    { status: "FAILED", amount: amount("12345678.90"), method: "ONLINE", paidAt: null },
    { status: "PAID", amount: amount("100.01"), method: "ONLINE", paidAt: createdAt },
  ],
};

function mockList(t: TestContext, rows: (typeof order)[], count: number) {
  const findMany = t.mock.fn((_query: Prisma.OrderFindManyArgs) => Promise.resolve(rows));
  const countOrders = t.mock.fn((_query: Prisma.OrderCountArgs) => Promise.resolve(count));
  const db = { order: { findMany, count: countOrders }, $transaction: Promise.all.bind(Promise) } as unknown as NonNullable<Parameters<typeof listOrders>[1]>;
  return { db, findMany, countOrders };
}

test("lists orders with default pagination, stable sorting and safe payment records", async (t) => {
  const { db, findMany } = mockList(t, [order], 21);
  const result = await listOrders({}, db);
  assert.deepEqual(result.pagination, { page: 1, pageSize: 20, totalItems: 21, totalPages: 2 });
  assert.equal(result.items[0].totalAmount, "12345678.90");
  assert.equal(result.items[0].createdAt, createdAt.toISOString());
  assert.deepEqual(result.items[0].paymentRecords, [
    { status: "FAILED", amount: "12345678.90", method: "ONLINE", paidAt: null },
    { status: "PAID", amount: "100.01", method: "ONLINE", paidAt: createdAt.toISOString() },
  ]);
  assert.equal(Object.hasOwn(result.items[0], "payments"), false);
  const query = findMany.mock.calls[0].arguments[0];
  assert.equal(query?.skip, 0);
  assert.equal(query?.take, 20);
  assert.deepEqual(query?.orderBy, [{ createdAt: "desc" }, { id: "desc" }]);
  assert.deepEqual(query?.select?.customer, { select: { name: true } });
});

test("applies the same filters to results and count before custom pagination", async (t) => {
  const { db, findMany, countOrders } = mockList(t, [], 0);
  for (const q of ["HHM-101", "Sample Customer", "  50%_  "]) {
    const result = await listOrders({
      page: "2", pageSize: "50", status: "QUOTED", orderType: "CUSTOM", q,
    }, db);
    assert.deepEqual(result, {
      items: [], pagination: { page: 2, pageSize: 50, totalItems: 0, totalPages: 0 },
    });
    const query = findMany.mock.calls.at(-1)?.arguments[0];
    const contains = q === "  50%_  " ? "50\\%\\_" : q;
    assert.deepEqual(query?.where, {
      status: "QUOTED",
      orderType: "CUSTOM",
      OR: [
        { orderNumber: { contains, mode: "insensitive" } },
        { customer: { name: { contains, mode: "insensitive" } } },
      ],
    });
    assert.deepEqual(countOrders.mock.calls.at(-1)?.arguments[0], { where: query?.where });
    assert.equal(query?.skip, 50);
    assert.equal(query?.take, 50);
  }
});

test("rejects invalid, repeated and malformed list parameters before querying", async (t) => {
  const { db, findMany, countOrders } = mockList(t, [], 0);
  const badQueries = [
    { page: "0" }, { page: "-1" }, { page: "2.5" }, { page: "1\n" },
    { page: "9007199254740991", pageSize: "50" }, { pageSize: "51" },
    { pageSize: ["20", "30"] }, { status: ["DELIVERED", "QUOTED"] },
    { status: "PAID" }, { orderType: "standard" }, { q: { value: "name" } },
    { q: ["one", "two"] }, { q: " " }, { q: "a".repeat(101) },
    { q: "a\u0000b" }, { "page[x]": "2" }, { sort: "oldest" },
  ];
  for (const query of badQueries) await assert.rejects(listOrders(query, db), InvalidOrderRequest);
  assert.equal(findMany.mock.callCount(), 0);
  assert.equal(countOrders.mock.callCount(), 0);
});

test("validates order IDs and returns null for a missing order", async (t) => {
  const findUnique = t.mock.fn((_query: Prisma.OrderFindUniqueArgs) => Promise.resolve(null));
  const db = { order: { findUnique } } as unknown as NonNullable<Parameters<typeof getOrderDetails>[1]>;
  await assert.rejects(getOrderDetails("invalid", db), InvalidOrderRequest);
  await assert.rejects(getOrderDetails(orderId + "\n", db), InvalidOrderRequest);
  assert.equal(findUnique.mock.callCount(), 0);
  assert.equal(await getOrderDetails(orderId, db), null);
  assert.deepEqual(findUnique.mock.calls[0].arguments[0].where, { id: orderId });
});

test("returns order details with historical prices and a chronological status history query", async (t) => {
  let pickMeTrackingUrl: string | null = null;
  const history = [
    { id: "history-1", status: "PENDING_REVIEW", note: null, changedById: null, createdAt },
    {
      id: "history-2", status: "CONFIRMED", note: "Confirmed", changedById: "owner",
      createdAt: new Date("2026-12-04T09:00:00.000Z"),
    },
  ];
  const findUnique = t.mock.fn((_query: Prisma.OrderFindUniqueArgs) => Promise.resolve({
    ...order,
    pickMeTrackingUrl,
    customer: { ...order.customer, email: "customer@example.test", phone: null },
    deliveryAddress: "Sample delivery address",
    deliveryPhone: null,
    deliveryNotes: null,
    customerNotes: null,
    ownerNotes: "Owner note",
    subtotal: amount("34.30"),
    discountAmount: amount("2"),
    deliveryFee: amount("3.70"),
    confirmedAt: history[1].createdAt,
    preparedAt: null,
    deliveredAt: null,
    cancelledAt: null,
    updatedAt: history[1].createdAt,
    items: [{
      id: "item-1", itemName: "Cake at checkout", quantity: 2,
      unitPrice: amount("17.15"), subtotal: amount("34.30"), notes: null,
    }],
    statusHistory: history,
  }));
  const db = { order: { findUnique } } as unknown as NonNullable<Parameters<typeof getOrderDetails>[1]>;
  const result = await getOrderDetails(orderId, db);
  assert.ok(result);
  assert.equal(result.pickMeTrackingUrl, null);
  assert.equal(result.items[0].itemName, "Cake at checkout");
  assert.equal(result.items[0].unitPrice, "17.15");
  assert.equal(result.items[0].subtotal, "34.30");
  assert.equal(result.discountAmount, "2.00");
  assert.equal(result.confirmedAt, history[1].createdAt.toISOString());
  assert.equal(result.preparedAt, null);
  assert.deepEqual(result.statusHistory.map((entry) => entry.createdAt),
    history.map((entry) => entry.createdAt.toISOString()));
  assert.equal(Object.hasOwn(result, "payments"), false);

  const query = findUnique.mock.calls[0].arguments[0];
  assert.equal(query.select?.pickMeTrackingUrl, true);
  assert.deepEqual(query.select?.statusHistory, {
    select: { id: true, status: true, note: true, createdAt: true, changedById: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  assert.deepEqual(query.select?.customer, { select: { name: true, email: true, phone: true } });
  assert.deepEqual(query.select?.payments, {
    select: { status: true, amount: true, method: true, paidAt: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  assert.deepEqual(query.select?.items, {
    select: { id: true, itemName: true, quantity: true, unitPrice: true, subtotal: true, notes: true },
  });
  pickMeTrackingUrl = "https://tracking.example/saved";
  assert.equal((await getOrderDetails(orderId, db))?.pickMeTrackingUrl, pickMeTrackingUrl);
});
