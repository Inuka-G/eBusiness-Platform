import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, test } from "node:test";
import { PrismaClient, type OrderStatus } from "@prisma/client";
import { cancelOrder, type OrderCancellationIntegrations } from "../src/services/orderCancellation.service.js";
import { getOrderDetails } from "../src/services/order.service.js";
import { OrderReviewError, reviewStandardOrder, type OrderReviewIntegrations } from "../src/services/orderReview.service.js";
import {
  createPickMeTrackingVerifier,
  prismaOrderTrackingPersistence,
  updateOrderTracking,
  type OrderTrackingIntegrations,
} from "../src/services/orderTracking.service.js";

const target = process.env.MEMBER4_TEST_DATABASE_URL;
const link = (name: string) => `https://tracking.example/${name}`;
const tracking = {
  policy: { approvedHosts: ["tracking.example"], eligibleStages: ["READY_FOR_DELIVERY"], notification: "disabled" },
  persistence: prismaOrderTrackingPersistence,
} satisfies OrderTrackingIntegrations;
const conflict = (error: unknown) => error instanceof OrderReviewError && error.status === 409;

function gate() {
  let open!: () => void;
  const ready = new Promise<void>((resolve) => { open = resolve; });
  return { ready, open };
}

function waitUntil(signal: ReturnType<typeof gate>, operation: Promise<unknown>) {
  return Promise.race([signal.ready, operation.then(() => {
    throw new Error("Operation finished before the expected transaction checkpoint");
  })]);
}

function pauseAfterTrackingWrite(written: ReturnType<typeof gate>, release: ReturnType<typeof gate>): OrderTrackingIntegrations {
  return {
    ...tracking,
    policy: { ...tracking.policy, notification: "required" },
    async recordNotificationHandoff() { written.open(); await release.ready; },
  };
}

function signalTrackingRead(signal: ReturnType<typeof gate>): OrderTrackingIntegrations {
  return {
    ...tracking,
    persistence: {
      ...prismaOrderTrackingPersistence,
      async readUrl(tx, id) {
        const url = await prismaOrderTrackingPersistence.readUrl(tx, id);
        signal.open();
        return url;
      },
    },
  };
}

// Opt in only with an expressly authorized, disposable and migrated test database.
describe("Member 4 PostgreSQL integration", { skip: !target }, () => {
  let db: PrismaClient;
  let customerId = "";
  let ownerId = "";
  let productId = "";
  const createdOrders: string[] = [];
  const testKey = randomUUID();

  before(async () => {
    assert.ok(target);
    const url = new URL(target);
    assert.equal(url.protocol, "postgresql:");
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.port, "55432");
    assert.equal(url.pathname, "/ebusiness_task8_test");
    assert.ok(!url.search && !url.hash, "Test URL must have no connection overrides");
    db = new PrismaClient({ datasourceUrl: target });
    const [actual] = await db.$queryRaw<{ name: string; address: string; port: number }[]>
      `SELECT current_database() AS name, host(inet_server_addr()) AS address, inet_server_port() AS port`;
    assert.deepEqual(actual, { name: "ebusiness_task8_test", address: "127.0.0.1", port: 55432 });

    await db.$transaction(async (tx) => {
      customerId = (await tx.user.create({ data: { name: "Synthetic customer", email: `customer-${testKey}@example.invalid` } })).id;
      ownerId = (await tx.user.create({ data: { name: "Synthetic owner", email: `owner-${testKey}@example.invalid`, role: "OWNER" } })).id;
      productId = (await tx.product.create({ data: {
        name: "Synthetic cake", category: "test", slug: testKey, sellingPrice: "1200.50",
      } })).id;
    });
  });

  after(async () => {
    if (!db) return;
    try {
      // All IDs are generated for this run. An empty list matches no rows.
      if (productId) {
        await db.$transaction([
          db.order.deleteMany({ where: { id: { in: createdOrders } } }),
          db.product.deleteMany({ where: { id: productId } }),
          db.user.deleteMany({ where: { id: { in: [customerId, ownerId] } } }),
        ]);
      }
    } finally {
      await db.$disconnect();
    }
  });

  async function createOrder(status: OrderStatus = "READY_FOR_DELIVERY") {
    const order = await db.order.create({
      data: {
        orderNumber: `TEST-${randomUUID()}`, customerId, status,
        subtotal: "1200.50", totalAmount: "1200.50", ownerNotes: "Synthetic order",
        items: { create: { productId, itemName: "Cake at checkout", quantity: 1, unitPrice: "1200.50", subtotal: "1200.50" } },
      },
    });
    createdOrders.push(order.id);
    return order;
  }

  const readOrder = (id: string) => db.order.findUniqueOrThrow({ where: { id } });
  const change = (id: string, name: string, options = tracking as OrderTrackingIntegrations) =>
    updateOrderTracking(id, { url: link(name) }, options, db);

  const cancel = (id: string, extra: Partial<OrderCancellationIntegrations> = {}) => cancelOrder(id, {
    action: "cancel", expectedStatus: "READY_FOR_DELIVERY", reason: "Synthetic race",
  }, ownerId, {
    policy: { STANDARD: ["READY_FOR_DELIVERY"] },
    async releaseUnusedReservation(tx, orderId) {
      assert.equal(await tx.orderIngredientUsage.count({ where: { orderId } }), 0);
      return { outcome: "nothing-to-release" };
    },
    async assessRefund() { return "not-required"; },
    ...extra,
  }, db);

  test("persists and reads the renamed field, updates it and preserves unrelated fields on an unchanged replay", async () => {
    const order = await createOrder();
    assert.equal((await getOrderDetails(order.id, db))?.pickMeTrackingUrl, null);
    assert.equal((await change(order.id, "first")).pickMeTrackingUrl, link("first"));
    const updated = await change(order.id, "second");
    assert.equal((await getOrderDetails(order.id, db))?.pickMeTrackingUrl, link("second"));
    const verify = createPickMeTrackingVerifier(prismaOrderTrackingPersistence, tracking.policy);
    assert.equal(await db.$transaction((tx) => verify(tx, order.id)), "satisfied");
    assert.deepEqual(await change(order.id, "second"), updated);
    assert.deepEqual(await readOrder(order.id), {
      ...order, pickMeTrackingUrl: link("second"), updatedAt: new Date(updated.updatedAt),
    });
  });

  test("rolls back a real tracking write when its required handoff fails", async () => {
    const order = await createOrder();
    await assert.rejects(change(order.id, "rollback", {
      ...tracking,
      policy: { ...tracking.policy, notification: "required" },
      async recordNotificationHandoff(tx) {
        assert.equal(await prismaOrderTrackingPersistence.readUrl(tx, order.id), link("rollback"));
        throw new Error("Synthetic handoff failure");
      },
    }), /Synthetic handoff failure/);
    assert.deepEqual(await readOrder(order.id), order);
  });

  test("one of two overlapping tracking writes commits", async () => {
    const { id } = await createOrder();
    const written = gate(), release = gate(), read = gate();
    const winner = change(id, "winner", pauseAfterTrackingWrite(written, release));
    await waitUntil(written, winner);
    const loser = change(id, "loser", signalTrackingRead(read));
    const rejected = assert.rejects(loser, conflict);
    try { await waitUntil(read, loser); } finally { release.open(); }
    await Promise.all([winner, rejected]);
    assert.equal((await readOrder(id)).pickMeTrackingUrl, link("winner"));
  });

  test("a committed cancellation rejects an overlapping tracking update", async () => {
    const { id } = await createOrder();
    const written = gate(), release = gate(), read = gate();
    const winner = cancel(id, { async recordNotificationHandoff() { written.open(); await release.ready; } });
    await waitUntil(written, winner);
    const loser = change(id, "cancelled", signalTrackingRead(read));
    const rejected = assert.rejects(loser, conflict);
    try { await waitUntil(read, loser); } finally { release.open(); }
    await Promise.all([winner, rejected]);
    const saved = await readOrder(id);
    assert.equal(saved.status, "CANCELLED");
    assert.equal(saved.pickMeTrackingUrl, null);
    assert.equal(await db.orderStatusHistory.count({ where: { orderId: id, status: "CANCELLED" } }), 1);
  });

  test("a committed tracking update rejects an overlapping cancellation", async () => {
    const { id } = await createOrder();
    const written = gate(), release = gate(), read = gate();
    const winner = change(id, "track-first", pauseAfterTrackingWrite(written, release));
    await waitUntil(written, winner);
    const loser = cancel(id, { async assessRefund() { read.open(); return "not-required"; } });
    const rejected = assert.rejects(loser, conflict);
    try { await waitUntil(read, loser); } finally { release.open(); }
    await Promise.all([winner, rejected]);
    const saved = await readOrder(id);
    assert.equal(saved.status, "READY_FOR_DELIVERY");
    assert.equal(saved.pickMeTrackingUrl, link("track-first"));
    assert.equal(await db.orderStatusHistory.count({ where: { orderId: id } }), 0);
  });

  test("concurrent confirmations create one owner-attributed history row and call reservation once", async () => {
    const { id } = await createOrder("PENDING_REVIEW");
    const written = gate(), release = gate(), read = gate();
    let reservations = 0;
    const integrations: OrderReviewIntegrations = {
      confirmation: {
        paymentWorkflow: "payment-first",
        async checkDeliveryDate() { return "eligible"; },
        async checkPayment() { return "eligible"; },
        async reserveIngredients() { reservations++; return "reserved"; },
      },
      async recordNotificationHandoff() { written.open(); await release.ready; },
    };
    const body = { action: "confirm", expectedStatus: "PENDING_REVIEW" };
    const winner = reviewStandardOrder(id, body, ownerId, integrations, db);
    await waitUntil(written, winner);
    assert.ok(integrations.confirmation);
    const loser = reviewStandardOrder(id, body, ownerId, {
      confirmation: { ...integrations.confirmation, async checkPayment() { read.open(); return "eligible"; } },
    }, db);
    const rejected = assert.rejects(loser, conflict);
    try { await waitUntil(read, loser); } finally { release.open(); }
    await Promise.all([winner, rejected]);
    assert.equal(reservations, 1);
    const history = await db.orderStatusHistory.findMany({ where: { orderId: id } });
    assert.equal(history.length, 1);
    assert.equal(history[0].status, "CONFIRMED");
    assert.equal(history[0].changedById, ownerId);
    assert.deepEqual((await readOrder(id)).confirmedAt, history[0].createdAt);
  });
});
