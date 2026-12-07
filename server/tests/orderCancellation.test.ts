import assert from "node:assert/strict";
import test from "node:test";
import { OrderStatus, OrderType, Prisma } from "@prisma/client";
import { cancelOrder, type OrderCancellationIntegrations } from "../src/services/orderCancellation.service.js";
import { InvalidOrderRequest } from "../src/services/order.service.js";
import { OrderReviewError } from "../src/services/orderReview.service.js";

const id = "c" + "a".repeat(24);
const ownerId = "c" + "b".repeat(24);
const customerId = "c" + "d".repeat(24);
const request = { action: "cancel", expectedStatus: OrderStatus.IN_PREPARATION, reason: "  Customer requested cancellation  " };
const stages = ["CONFIRMED", "IN_PREPARATION", "READY_FOR_DELIVERY"] as const;
type CancellationEvent = Parameters<NonNullable<OrderCancellationIntegrations["recordRefundHandoff"]>>[1];
type NotificationEvent = Parameters<NonNullable<OrderCancellationIntegrations["recordNotificationHandoff"]>>[1];
type State = { status: OrderStatus; orderType: OrderType };

// Models staged writes, not PostgreSQL isolation or Member 6's stock calculations.
function fixture(state: Partial<State> | null = {}) {
  let order: State | null = state === null ? null : { status: "IN_PREPARATION", orderType: "STANDARD", ...state };
  const committed = {
    updates: [] as Prisma.OrderUpdateManyArgs[],
    history: [] as Prisma.OrderStatusHistoryUncheckedCreateInput[],
    refunds: [] as CancellationEvent[],
    notifications: [] as NotificationEvent[],
    unused: 600,
    consumed: 400,
  };
  const attempts = { transactions: 0, release: 0, refund: 0, notification: 0 };
  let activeTx: Prisma.TransactionClient | undefined;
  let conflict = false;
  let failRefund = false;
  let failNotification = false;
  let failCommit = false;
  let pending: typeof committed;
  const integrations: OrderCancellationIntegrations = {
    policy: { STANDARD: stages, CUSTOM: stages },
    assessRefund: async (tx, input) => {
      assert.equal(tx, activeTx);
      assert.equal(input.id, id);
      assert.equal(input.totalAmount.toFixed(2), "1200.00");
      assert.equal(pending.updates.length, 0);
      return "required";
    },
    releaseUnusedReservation: async (tx, orderId) => {
      assert.equal(tx, activeTx);
      assert.equal(orderId, id);
      assert.equal(pending.updates.length, 1);
      attempts.release++;
      pending.unused = 0;
      return { outcome: "released" };
    },
    recordRefundHandoff: async (tx, event) => {
      assert.equal(tx, activeTx);
      assert.equal(pending.history.length, 1);
      attempts.refund++;
      pending.refunds.push(event);
      if (failRefund) throw new Error("refund write failed");
    },
    recordNotificationHandoff: async (tx, event) => {
      assert.equal(tx, activeTx);
      assert.equal(pending.history.length, 1);
      attempts.notification++;
      pending.notifications.push(event);
      if (failNotification) throw new Error("notification write failed");
    },
  };

  const db = {
    async $transaction(run: (tx: Prisma.TransactionClient) => Promise<unknown>, options: { isolationLevel: string }) {
      attempts.transactions++;
      assert.equal(options.isolationLevel, Prisma.TransactionIsolationLevel.Serializable);
      pending = { ...committed, updates: [...committed.updates], history: [...committed.history],
        refunds: [...committed.refunds], notifications: [...committed.notifications] };
      let next = order;
      activeTx = {
        order: {
          async findUnique(args: Prisma.OrderFindUniqueArgs) {
            assert.deepEqual(args.where, { id });
            return order && { ...order, orderNumber: "HHM-120", customerId, totalAmount: new Prisma.Decimal("1200") };
          },
          async updateMany(args: Prisma.OrderUpdateManyArgs) {
            assert.ok(order);
            assert.deepEqual(args.where, { id, ...order });
            if (conflict) return { count: 0 };
            assert.equal(args.data.status, "CANCELLED");
            next = { ...order, status: "CANCELLED" };
            pending.updates.push(args);
            return { count: 1 };
          },
        },
        orderStatusHistory: {
          async create(args: { data: Prisma.OrderStatusHistoryUncheckedCreateInput }) {
            pending.history.push(args.data);
            return { id: "history-1" };
          },
        },
      } as unknown as Prisma.TransactionClient;
      const result = await run(activeTx);
      if (failCommit) {
        throw new Prisma.PrismaClientKnownRequestError("Internal conflict detail", {
          code: "P2034", clientVersion: Prisma.prismaVersion.client,
        });
      }
      order = next;
      Object.assign(committed, pending);
      return result;
    },
  } as unknown as NonNullable<Parameters<typeof cancelOrder>[4]>;
  return {
    committed,
    attempts,
    integrations,
    run: (body: unknown = request, orderId = id) => cancelOrder(orderId, body, ownerId, integrations, db),
    approveCustom() {
      integrations.verifyCustomHandoff = async (tx, orderId) => {
        assert.equal(tx, activeTx);
        assert.equal(orderId, id);
        return "satisfied";
      };
    },
    conflict() { conflict = true; },
    failRefund() { failRefund = true; },
    failNotification() { failNotification = true; },
    failCommit() { failCommit = true; },
  };
}

function errorWith(status: OrderReviewError["status"], message: RegExp) {
  return (error: unknown) =>
    error instanceof OrderReviewError && error.status === status && message.test(error.message);
}

for (const stage of stages) {
  test(`cancels from approved stage ${stage} and records one timestamp, history entry and handoff per integration`, async () => {
    const f = fixture({ status: stage });
    const result = await f.run({ ...request, expectedStatus: stage });
    const timestamp = f.committed.history[0].createdAt;
    assert.ok(timestamp instanceof Date);
    assert.deepEqual(result, { id, status: "CANCELLED", cancelledAt: timestamp.toISOString() });
    assert.deepEqual(f.committed.updates[0].data, { status: "CANCELLED", cancelledAt: timestamp });
    assert.deepEqual(f.committed.history, [{
      orderId: id, status: "CANCELLED", note: "Customer requested cancellation", changedById: ownerId, createdAt: timestamp,
    }]);
    assert.deepEqual(f.committed.refunds, [{
      historyId: "history-1", action: "cancel", orderId: id, orderNumber: "HHM-120", customerId,
      previousStatus: stage, status: "CANCELLED", occurredAt: timestamp,
    }]);
    assert.deepEqual(f.committed.notifications, f.committed.refunds);
    assert.equal(f.committed.unused, 0);
    assert.equal(f.committed.consumed, 400);
  });
}

test("rejects unsupported, terminal and unapproved cancellation stages", async () => {
  for (const status of ["PENDING_REVIEW", "QUOTED", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"] as const) {
    const f = fixture({ status });
    await assert.rejects(f.run({ ...request, expectedStatus: status }), errorWith(409, /current state/));
    assert.equal(f.attempts.release, 0);
    assert.equal(f.attempts.notification, 0);
  }
  const f = fixture();
  f.integrations.policy = { STANDARD: ["CONFIRMED"] };
  await assert.rejects(f.run(), errorWith(409, /not approved/));
  delete f.integrations.policy;
  await assert.rejects(f.run(), errorWith(503, /policy/));
  assert.equal(f.attempts.transactions, 1);
});

test("validates the request and ID before querying; handles missing orders and stale expected status", async () => {
  const f = fixture();
  for (const body of [
    null, [], {}, { ...request, action: "advance" }, { ...request, expectedStatus: "PAID" },
    { ...request, reason: undefined }, { ...request, reason: " " }, { ...request, reason: "a".repeat(501) },
    { ...request, reason: "x\u0000" }, { ...request, changedById: ownerId }, { ...request, targetStatus: "CANCELLED" },
  ]) {
    await assert.rejects(f.run(body), InvalidOrderRequest);
  }
  await assert.rejects(f.run(request, "invalid"), InvalidOrderRequest);
  assert.equal(f.attempts.transactions, 0);
  await assert.rejects(fixture(null).run(), errorWith(404, /not found/));
  await assert.rejects(f.run({ ...request, expectedStatus: "CONFIRMED" }), errorWith(409, /expected state/));
  assert.equal(f.committed.updates.length, 0);
});

test("requires inventory reconciliation and delegates the case where nothing remains to release", async () => {
  const f = fixture();
  delete f.integrations.releaseUnusedReservation;
  await assert.rejects(f.run(), errorWith(503, /reservation release/));
  f.integrations.releaseUnusedReservation = async () => ({ outcome: "unavailable" });
  await assert.rejects(f.run(), errorWith(503, /reservation release/));
  f.integrations.releaseUnusedReservation = async () => ({ outcome: "conflict" });
  await assert.rejects(f.run(), errorWith(409, /reconciled/));
  assert.equal(f.committed.updates.length, 0);
  assert.equal(f.attempts.refund, 0);
  assert.equal(f.attempts.notification, 0);
  f.committed.unused = 0;
  f.integrations.releaseUnusedReservation = async () => ({ outcome: "nothing-to-release" });
  assert.equal((await f.run()).status, "CANCELLED");
  assert.equal(f.committed.consumed, 400);
});

test("requires authoritative payment assessment and records a refund handoff only when required", async () => {
  const f = fixture();
  delete f.integrations.assessRefund;
  await assert.rejects(f.run(), errorWith(503, /refund assessment/));
  f.integrations.assessRefund = async () => "unavailable";
  await assert.rejects(f.run(), errorWith(503, /refund assessment/));
  f.integrations.assessRefund = async () => "required";
  delete f.integrations.recordRefundHandoff;
  await assert.rejects(f.run(), errorWith(503, /refund handoff/));
  assert.equal(f.attempts.release, 0);
  assert.equal(f.attempts.notification, 0);
  f.integrations.assessRefund = async () => "not-required";
  assert.equal((await f.run()).status, "CANCELLED");
  assert.equal(f.committed.refunds.length, 0);
  assert.equal(f.committed.notifications.length, 1);
});

test("requires approved custom-order eligibility and a verified handoff on the existing order", async () => {
  const f = fixture({ orderType: "CUSTOM" });
  f.integrations.policy = { STANDARD: stages };
  await assert.rejects(f.run(), errorWith(503, /policy/));
  f.integrations.policy.CUSTOM = stages;
  await assert.rejects(f.run(), errorWith(503, /Custom order handoff/));
  f.integrations.verifyCustomHandoff = async () => "unsatisfied";
  await assert.rejects(f.run(), errorWith(409, /Custom order handoff/));
  assert.equal(f.attempts.release, 0);
  f.approveCustom();
  assert.equal((await f.run()).status, "CANCELLED");
  assert.equal(f.attempts.release, 1);
});

test("repeated and conflicting cancellation attempts do not duplicate releases or handoffs", async () => {
  const f = fixture();
  await f.run();
  await assert.rejects(f.run(), errorWith(409, /expected state/));
  assert.equal(f.attempts.release, 1);
  assert.equal(f.committed.refunds.length, 1);
  assert.equal(f.committed.notifications.length, 1);
  assert.equal(f.committed.history.length, 1);
  const competing = fixture();
  competing.conflict();
  await assert.rejects(competing.run(), errorWith(409, /changed during cancellation/));
  assert.equal(competing.attempts.release, 0);
  assert.equal(competing.attempts.refund, 0);
  assert.equal(competing.attempts.notification, 0);
});

test("aborts staged writes if release, refund, notification or transaction commit fails", async () => {
  const release = fixture();
  const releaseUnused = release.integrations.releaseUnusedReservation;
  assert.ok(releaseUnused);
  release.integrations.releaseUnusedReservation = async (tx, orderId) => {
    await releaseUnused(tx, orderId);
    throw new Error("inventory write failed");
  };
  await assert.rejects(release.run(), /inventory write failed/);
  assert.equal(release.attempts.refund, 0);
  assert.equal(release.attempts.notification, 0);

  const refund = fixture();
  refund.failRefund();
  await assert.rejects(refund.run(), /refund write failed/);
  assert.equal(refund.attempts.notification, 0);

  const notification = fixture();
  notification.failNotification();
  await assert.rejects(notification.run(), /notification write failed/);

  const commit = fixture();
  commit.failCommit();
  await assert.rejects(commit.run(), errorWith(409, /^Order cancellation conflicted/));

  for (const f of [release, refund, notification, commit]) {
    assert.deepEqual(f.committed, {
      updates: [], history: [], refunds: [], notifications: [], unused: 600, consumed: 400,
    });
  }
});
