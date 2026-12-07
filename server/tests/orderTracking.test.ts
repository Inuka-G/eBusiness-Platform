import assert from "node:assert/strict";
import test from "node:test";
import { DeliveryMethod, OrderStatus, OrderType, Prisma } from "@prisma/client";
import { InvalidOrderRequest } from "../src/services/order.service.js";
import { OrderReviewError } from "../src/services/orderReview.service.js";
import {
  createPickMeTrackingVerifier,
  prismaOrderTrackingPersistence,
  updateOrderTracking,
  validateTrackingUrl,
  type OrderTrackingIntegrations,
  type OrderTrackingPersistence,
} from "../src/services/orderTracking.service.js";

const host = "tracking.example";
const url = `https://${host}/delivery/123?token=test`;
const id = "c" + "a".repeat(24);
const oldDate = new Date("2026-12-01T10:00:00.000Z");
const newDate = new Date("2026-12-01T11:00:00.000Z");
type State = { status: OrderStatus; deliveryMethod: DeliveryMethod; orderType: OrderType };
type Event = Parameters<NonNullable<OrderTrackingIntegrations["recordNotificationHandoff"]>>[1];

// Stages an adapter write and handoff to test the boundary without a database.
function fixture(state: Partial<State> | null = {}, initialUrl: string | null = null) {
  const order: State | null = state === null ? null : {
    status: "READY_FOR_DELIVERY", deliveryMethod: "PICKME_FLASH", orderType: "STANDARD", ...state,
  };
  const committed = { url: initialUrl, updatedAt: oldDate, events: [] as Event[] };
  const attempts = { transactions: 0, writes: 0, notifications: 0 };
  let tx: Prisma.TransactionClient;
  let staged: typeof committed;
  let conflict: "tracking" | "cancellation" | undefined;
  let failHandoff = false;
  let failCommit = false;
  const persistence: OrderTrackingPersistence = {
    async readUrl(client, orderId) {
      assert.equal(client, tx);
      assert.equal(orderId, id);
      return staged.url;
    },
    async writeUrl(client, change) {
      assert.equal(client, tx);
      attempts.writes++;
      assert.ok(order);
      assert.deepEqual(change, {
        orderId: id, expectedStatus: order.status, expectedDeliveryMethod: order.deliveryMethod,
        expectedUpdatedAt: committed.updatedAt, expectedUrl: committed.url, url,
      });
      const currentStatus = conflict === "cancellation" ? "CANCELLED" : order.status;
      const currentUrl = conflict === "tracking" ? `https://${host}/competing-link` : committed.url;
      if (currentStatus !== change.expectedStatus || currentUrl !== change.expectedUrl) {
        return { outcome: "conflict" };
      }
      staged.url = change.url;
      staged.updatedAt = newDate;
      return { outcome: "saved", url: change.url, updatedAt: newDate, revisionId: "tracking-revision-1" };
    },
  };
  const integrations: OrderTrackingIntegrations = {
    policy: { approvedHosts: [host], eligibleStages: ["READY_FOR_DELIVERY", "OUT_FOR_DELIVERY"], notification: "required" },
    persistence,
    async recordNotificationHandoff(client, event) {
      assert.equal(client, tx);
      assert.equal(staged.url, url);
      attempts.notifications++;
      staged.events.push(event);
      if (failHandoff) throw new Error("handoff failed");
    },
  };
  const db = {
    async $transaction(run: (client: Prisma.TransactionClient) => Promise<unknown>, options: { isolationLevel: string }) {
      attempts.transactions++;
      assert.equal(options.isolationLevel, Prisma.TransactionIsolationLevel.Serializable);
      staged = { ...committed, events: [...committed.events] };
      // Any write to order status, history, payments or inventory would hit a missing method.
      tx = { order: { async findUnique(query: Prisma.OrderFindUniqueArgs) {
        assert.deepEqual(query.where, { id });
        if (query.select?.pickMeTrackingUrl) {
          assert.deepEqual(query.select, { pickMeTrackingUrl: true });
          return order && { pickMeTrackingUrl: staged.url };
        }
        assert.deepEqual(query.select, {
          orderType: true, deliveryMethod: true, status: true, updatedAt: true, orderNumber: true, customerId: true,
        });
        return order && { ...order, updatedAt: staged.updatedAt, orderNumber: "HHM-101", customerId: "customer-1" };
      },
      async updateManyAndReturn(query: Prisma.OrderUpdateManyAndReturnArgs) {
        assert.ok(order);
        assert.deepEqual(query.where, {
          id, status: order.status, deliveryMethod: order.deliveryMethod,
          updatedAt: committed.updatedAt, pickMeTrackingUrl: committed.url,
        });
        assert.ok(query.data.updatedAt instanceof Date);
        assert.deepEqual(query.data, { pickMeTrackingUrl: url, updatedAt: query.data.updatedAt });
        assert.deepEqual(query.select, { pickMeTrackingUrl: true, updatedAt: true });
        assert.ok(order.status === "READY_FOR_DELIVERY" || order.status === "OUT_FOR_DELIVERY");
        assert.equal(order.deliveryMethod, "PICKME_FLASH");
        const result = await persistence.writeUrl(tx, {
          orderId: id, expectedStatus: order.status, expectedDeliveryMethod: order.deliveryMethod,
          expectedUpdatedAt: committed.updatedAt, expectedUrl: committed.url, url,
        });
        return result.outcome === "saved" ? [{ pickMeTrackingUrl: result.url, updatedAt: result.updatedAt }] : [];
      } } } as unknown as Prisma.TransactionClient;
      const result = await run(tx);
      if (failCommit) throw new Prisma.PrismaClientKnownRequestError("Internal detail", {
        code: "P2034", clientVersion: Prisma.prismaVersion.client,
      });
      Object.assign(committed, staged);
      return result;
    },
  } as unknown as NonNullable<Parameters<typeof updateOrderTracking>[3]>;
  return {
    attempts, committed, integrations, db,
    run: (body: unknown = { url }, orderId = id) => updateOrderTracking(orderId, body, integrations, db),
    conflict(kind: typeof conflict) { conflict = kind; },
    failHandoff() { failHandoff = true; },
    failCommit() { failCommit = true; },
  };
}

function errorWith(status: OrderReviewError["status"], message: RegExp) {
  return (error: unknown) =>
    error instanceof OrderReviewError && error.status === status && message.test(error.message);
}

test("accepts only canonical absolute HTTPS links on explicitly approved hosts and ports", () => {
  assert.equal(validateTrackingUrl(`  HTTPS://TRACKING.EXAMPLE:443/delivery/123?token=test  `, { approvedHosts: [host] }), url);
  assert.equal(validateTrackingUrl(`https://${host}:8443/link`, {
    approvedHosts: [host], approvedPortsByHost: new Map([[host, ["8443"]]]),
  }), `https://${host}:8443/link`);
  for (const invalid of [
    null, "", " ", "not a URL", `https://${host}/${"x".repeat(2048)}`, `http://${host}`,
    `ftp://${host}`, `https://user:pass@${host}`, `https://@${host}`, `https://${host}:8443`,
    "https://wrong.example", `https://${host}.wrong.example`, `https://prefix.${host}`,
    `https://${host}\\@wrong.example`, `https://${host}/bad%zz`, `https:///${host}`,
  ]) {
    assert.throws(() => validateTrackingUrl(invalid, { approvedHosts: [host] }), InvalidOrderRequest);
  }
});

test("rejects invalid bodies and IDs and fails closed for missing policies, hosts or storage", async () => {
  const f = fixture();
  for (const body of [null, [], {}, { url: null }, { url, ownerId: "owner" }, { url, status: "DELIVERED" }]) {
    await assert.rejects(f.run(body), InvalidOrderRequest);
  }
  await assert.rejects(f.run({ url }, "invalid"), InvalidOrderRequest);
  const policy = f.integrations.policy;
  assert.ok(policy);
  delete f.integrations.policy;
  await assert.rejects(f.run(), errorWith(503, /policy/));
  f.integrations.policy = { ...policy, approvedHosts: [] };
  await assert.rejects(f.run(), errorWith(503, /allowlist/));
  f.integrations.policy = policy;
  delete f.integrations.persistence;
  await assert.rejects(f.run(), errorWith(503, /storage/));
  assert.equal(f.attempts.transactions, 0);
});

test("rejects missing orders, pickup, owner delivery and ineligible or unapproved stages", async () => {
  await assert.rejects(fixture(null).run(), errorWith(404, /not found/));
  for (const deliveryMethod of ["PICKUP", "OWNER_DELIVERY"] as const) {
    const f = fixture({ deliveryMethod });
    await assert.rejects(f.run(), errorWith(409, /only supported for PickMe/));
    assert.equal(f.attempts.writes, 0);
  }
  for (const status of ["PENDING_REVIEW", "QUOTED", "CONFIRMED", "IN_PREPARATION", "DELIVERED", "CANCELLED"] as const) {
    const f = fixture({ status });
    await assert.rejects(f.run(), errorWith(409, /current order state/));
    assert.equal(f.attempts.notifications, 0);
  }
  const f = fixture({ status: "OUT_FOR_DELIVERY" });
  assert.ok(f.integrations.policy);
  f.integrations.policy.eligibleStages = ["READY_FOR_DELIVERY"];
  await assert.rejects(f.run(), errorWith(409, /current order state/));
});

test("updates a PickMe link atomically and makes canonical repeats a no-op", async () => {
  const f = fixture();
  const result = await f.run();
  assert.deepEqual(result, { id, pickMeTrackingUrl: url, updatedAt: newDate.toISOString() });
  assert.deepEqual(f.committed.events, [{
    eventId: "tracking-revision-1", orderId: id, orderNumber: "HHM-101", customerId: "customer-1",
    url, occurredAt: newDate,
  }]);
  assert.deepEqual(await f.run({ url: url.replace(host, host.toUpperCase()) }), result);
  assert.equal(f.attempts.writes, 1);
  assert.equal(f.attempts.notifications, 1);
});

test("allows an approved post-dispatch custom tracking edit only after verifying the handoff", async () => {
  const f = fixture({ status: "OUT_FOR_DELIVERY", orderType: "CUSTOM" });
  await assert.rejects(f.run(), errorWith(503, /Custom order handoff/));
  f.integrations.verifyCustomHandoff = async () => "unsatisfied";
  await assert.rejects(f.run(), errorWith(409, /Custom order handoff/));
  assert.equal(f.attempts.writes, 0);
  f.integrations.verifyCustomHandoff = async (_tx, orderId) => {
    assert.equal(orderId, id);
    return "satisfied";
  };
  assert.equal((await f.run()).pickMeTrackingUrl, url);
});

test("rejects competing tracking and cancellation writes without staging notifications", async () => {
  for (const kind of ["tracking", "cancellation"] as const) {
    const f = fixture();
    f.conflict(kind);
    await assert.rejects(f.run(), errorWith(409, /changed during tracking update/));
    assert.equal(f.committed.url, null);
    assert.equal(f.attempts.notifications, 0);
  }
});

test("blocks changed links without required notification storage and rolls back write or handoff failures", async () => {
  const missing = fixture();
  delete missing.integrations.recordNotificationHandoff;
  await assert.rejects(missing.run(), errorWith(503, /notification handoff/));
  assert.equal(missing.attempts.writes, 0);

  const storage = fixture();
  assert.ok(storage.integrations.persistence);
  storage.integrations.persistence.writeUrl = async () => ({ outcome: "unavailable" });
  await assert.rejects(storage.run(), errorWith(503, /storage/));
  assert.equal(storage.attempts.notifications, 0);

  const handoff = fixture();
  handoff.failHandoff();
  await assert.rejects(handoff.run(), /handoff failed/);
  const conflict = fixture();
  conflict.failCommit();
  await assert.rejects(conflict.run(), errorWith(409, /conflicted/));
  for (const f of [missing, storage, handoff, conflict]) {
    assert.deepEqual(f.committed, { url: null, updatedAt: oldDate, events: [] });
  }
});

test("dispatch verifier reuses approved storage and URL policy without performing a write", async () => {
  const f = fixture({}, url);
  const storage = f.integrations.persistence;
  assert.ok(storage);
  const verify = createPickMeTrackingVerifier(storage, { approvedHosts: [host] });
  const unavailable = createPickMeTrackingVerifier(storage, { approvedHosts: [] });
  const unapproved = createPickMeTrackingVerifier(storage, { approvedHosts: ["other.example"] });
  await f.db.$transaction(async (tx) => {
    assert.equal(await verify(tx, id), "satisfied");
    assert.equal(await unavailable(tx, id), "unavailable");
    assert.equal(await unapproved(tx, id), "unsatisfied");
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  assert.equal(f.attempts.writes, 0);
});

test("Prisma adapter reads a null link, conditionally saves it and returns persisted values", async () => {
  const f = fixture();
  f.integrations.persistence = prismaOrderTrackingPersistence;
  await f.db.$transaction(async (tx) => {
    assert.equal(await prismaOrderTrackingPersistence.readUrl(tx, id), null);
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  const saved = await f.run();
  assert.deepEqual(saved, { id, pickMeTrackingUrl: url, updatedAt: newDate.toISOString() });
  assert.match(f.committed.events[0].eventId, /^[0-9a-f-]{36}$/);
  const verify = createPickMeTrackingVerifier(prismaOrderTrackingPersistence, { approvedHosts: [host] });
  await f.db.$transaction(async (tx) => {
    assert.equal(await prismaOrderTrackingPersistence.readUrl(tx, id), url);
    assert.equal(await verify(tx, id), "satisfied");
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  assert.deepEqual(await f.run(), saved);
  assert.equal(f.attempts.writes, 1);
  assert.equal(f.attempts.notifications, 1);
});

test("Prisma adapter compares the previous URL and handles a lost conditional write", async () => {
  const previousUrl = `https://${host}/previous`;
  for (const kind of ["tracking", "cancellation"] as const) {
    const f = fixture({}, previousUrl);
    f.integrations.persistence = prismaOrderTrackingPersistence;
    f.conflict(kind);
    await assert.rejects(f.run(), errorWith(409, /changed during tracking update/));
    assert.equal(f.attempts.writes, 1);
    assert.equal(f.attempts.notifications, 0);
    assert.deepEqual(f.committed, { url: previousUrl, updatedAt: oldDate, events: [] });
  }
});

test("a required handoff failure blocks or rolls back the Prisma adapter write", async () => {
  const f = fixture();
  f.integrations.persistence = prismaOrderTrackingPersistence;
  const writer = f.integrations.recordNotificationHandoff;
  delete f.integrations.recordNotificationHandoff;
  await assert.rejects(f.run(), errorWith(503, /notification handoff/));
  assert.equal(f.attempts.writes, 0);
  f.integrations.recordNotificationHandoff = writer;
  f.failHandoff();
  await assert.rejects(f.run(), /handoff failed/);
  assert.equal(f.attempts.writes, 1);
  assert.deepEqual(f.committed, { url: null, updatedAt: oldDate, events: [] });
});
