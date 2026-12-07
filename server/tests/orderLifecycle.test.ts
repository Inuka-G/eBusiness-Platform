import assert from "node:assert/strict";
import test from "node:test";
import { DeliveryMethod, OrderStatus, OrderType, Prisma } from "@prisma/client";
import { advanceOrder, type OrderLifecycleIntegrations } from "../src/services/orderLifecycle.service.js";
import { InvalidOrderRequest } from "../src/services/order.service.js";
import { OrderReviewError } from "../src/services/orderReview.service.js";

const id = "c" + "a".repeat(24);
const ownerId = "c" + "b".repeat(24);
const customerId = "c" + "d".repeat(24);
const preparation = { action: "advance", expectedStatus: "CONFIRMED", targetStatus: "IN_PREPARATION" };
const readiness = { action: "advance", expectedStatus: "IN_PREPARATION", targetStatus: "READY_FOR_DELIVERY" };
const dispatch = { action: "advance", expectedStatus: "READY_FOR_DELIVERY", targetStatus: "OUT_FOR_DELIVERY" };
const delivery = { action: "advance", expectedStatus: "OUT_FOR_DELIVERY", targetStatus: "DELIVERED" };
const pickup = { ...delivery, expectedStatus: "READY_FOR_DELIVERY" };

type Handoff = NonNullable<OrderLifecycleIntegrations["recordNotificationHandoff"]>;
type Event = Parameters<Handoff>[1];
type Check = NonNullable<OrderLifecycleIntegrations["verifyReservation"]>;
type OrderState = {
  status: OrderStatus;
  orderType: OrderType;
  deliveryMethod: DeliveryMethod;
};

// A staged-write double tests the service's transaction boundary, not PostgreSQL isolation.
function fixture(state: Partial<OrderState> | null = {}) {
  let order: OrderState | null = state === null ? null : {
    status: "CONFIRMED", orderType: "STANDARD", deliveryMethod: "PICKME_FLASH", ...state,
  };
  const committed = {
    updates: [] as Prisma.OrderUpdateManyArgs[],
    history: [] as Prisma.OrderStatusHistoryUncheckedCreateInput[],
    events: [] as Event[],
    usage: 0,
  };
  const attempts = { transactions: 0, reservationChecks: 0, customChecks: 0, usage: 0, notifications: 0 };
  let activeTx: Prisma.TransactionClient | undefined;
  let stageUsage: (() => void) | undefined;
  let stageEvent: ((event: Event) => void) | undefined;
  let conflict = false;
  let failHistory = false;
  let failHandoff = false;
  let serialConflict = false;

  const verifyReservation: Check = async (tx, orderId) => {
    assert.equal(tx, activeTx);
    assert.equal(orderId, id);
    attempts.reservationChecks++;
    return "satisfied";
  };
  const integrations: OrderLifecycleIntegrations = {
    verifyReservation,
    readiness: { preparedAt: "on-readiness", usage: "required" },
    finalizeOrVerifyUsage: async (tx, orderId) => {
      assert.equal(tx, activeTx);
      assert.equal(orderId, id);
      assert.ok(stageUsage);
      attempts.usage++;
      stageUsage();
      return "satisfied";
    },
    pickMeDispatch: { tracking: "not-required" },
    recordNotificationHandoff: async (tx, event) => {
      assert.equal(tx, activeTx);
      assert.ok(stageEvent);
      attempts.notifications++;
      stageEvent(event);
      if (failHandoff) throw new Error("handoff failed");
    },
  };

  const db = {
    async $transaction(run: (tx: Prisma.TransactionClient) => Promise<unknown>, options: { isolationLevel: string }) {
      attempts.transactions++;
      assert.equal(options.isolationLevel, Prisma.TransactionIsolationLevel.Serializable);
      const updates: typeof committed.updates = [];
      const history: typeof committed.history = [];
      const events: typeof committed.events = [];
      let usage = 0;
      let nextOrder = order;
      stageUsage = () => {
        assert.equal(updates.length, 1, "usage must follow a successful claim");
        usage++;
      };
      stageEvent = (event) => {
        assert.equal(history.length, 1, "notification handoff must follow history");
        events.push(event);
      };
      activeTx = {
        order: {
          async findUnique(query: Prisma.OrderFindUniqueArgs) {
            assert.deepEqual(query.where, { id });
            return order === null ? null : { ...order, orderNumber: "HHM-123", customerId };
          },
          async updateMany(query: Prisma.OrderUpdateManyArgs) {
            assert.ok(order);
            assert.deepEqual(query.where, { id, ...order });
            if (conflict) return { count: 0 };
            assert.equal(typeof query.data.status, "string");
            nextOrder = { ...order, status: query.data.status as OrderStatus };
            updates.push(query);
            return { count: 1 };
          },
        },
        orderStatusHistory: {
          async create(query: { data: Prisma.OrderStatusHistoryUncheckedCreateInput }) {
            if (failHistory) throw new Error("history failed");
            history.push(query.data);
            return { id: `history-${committed.history.length + 1}` };
          },
        },
      } as unknown as Prisma.TransactionClient;
      const result = await run(activeTx);
      if (serialConflict) {
        throw new Prisma.PrismaClientKnownRequestError("Internal detail", {
          code: "P2034", clientVersion: Prisma.prismaVersion.client,
        });
      }
      order = nextOrder;
      committed.updates.push(...updates);
      committed.history.push(...history);
      committed.events.push(...events);
      committed.usage += usage;
      return result;
    },
  } as unknown as NonNullable<Parameters<typeof advanceOrder>[4]>;

  return {
    committed,
    attempts,
    integrations,
    run: (body: unknown, orderId = id) => advanceOrder(orderId, body, ownerId, integrations, db),
    runWithoutPolicy: (body: unknown) => advanceOrder(id, body, ownerId, undefined, db),
    approveCustomHandoff() {
      integrations.verifyCustomHandoff = async (tx, orderId) => {
        assert.equal(tx, activeTx);
        assert.equal(orderId, id);
        attempts.customChecks++;
        return "satisfied";
      };
    },
    conflict() { conflict = true; },
    failHistory() { failHistory = true; },
    failHandoff() { failHandoff = true; },
    serialConflict() { serialConflict = true; },
  };
}

function errorWith(status: OrderReviewError["status"], message: RegExp) {
  return (error: unknown) =>
    error instanceof OrderReviewError && error.status === status && message.test(error.message);
}

test("advances a standard PickMe order through preparation, readiness, dispatch and delivery", async () => {
  const f = fixture();
  for (const request of [preparation, readiness, dispatch, delivery]) {
    assert.equal((await f.run(request)).status, request.targetStatus);
  }
  assert.equal(f.attempts.reservationChecks, 1);
  assert.equal(f.committed.usage, 1);
  assert.deepEqual(f.committed.updates[0].data, { status: "IN_PREPARATION" });
  assert.deepEqual(f.committed.updates[2].data, { status: "OUT_FOR_DELIVERY" });
  const preparedAt = f.committed.updates[1].data.preparedAt;
  const deliveredAt = f.committed.updates[3].data.deliveredAt;
  assert.ok(preparedAt instanceof Date);
  assert.ok(deliveredAt instanceof Date);
  assert.deepEqual(f.committed.updates[1].data, { status: "READY_FOR_DELIVERY", preparedAt });
  assert.deepEqual(f.committed.updates[3].data, { status: "DELIVERED", deliveredAt });
  assert.equal(f.committed.history[1].createdAt, preparedAt);
  assert.equal(f.committed.history[3].createdAt, deliveredAt);
  for (const [index, request] of [preparation, readiness, dispatch, delivery].entries()) {
    const history = f.committed.history[index];
    assert.deepEqual(history, { orderId: id, status: request.targetStatus, changedById: ownerId, createdAt: history.createdAt });
    assert.deepEqual(f.committed.events[index], {
      historyId: `history-${index + 1}`, action: "advance", orderId: id,
      orderNumber: "HHM-123", customerId, previousStatus: request.expectedStatus,
      status: request.targetStatus, occurredAt: history.createdAt,
    });
  }
});

test("owner delivery requires dispatch and delivery transitions do not call inventory adapters", async () => {
  const f = fixture({ status: "READY_FOR_DELIVERY", deliveryMethod: "OWNER_DELIVERY" });
  delete f.integrations.pickMeDispatch;
  delete f.integrations.verifyReservation;
  delete f.integrations.finalizeOrVerifyUsage;
  await assert.rejects(f.run(pickup), errorWith(409, /transition/));
  await f.run(dispatch);
  const result = await f.run(delivery);
  assert.ok(f.committed.history[1].createdAt instanceof Date);
  assert.equal(result.deliveredAt, f.committed.history[1].createdAt.toISOString());
  assert.equal(f.attempts.reservationChecks, 0);
  assert.equal(f.attempts.usage, 0);
});

test("blocks pickup dispatch and requires explicit approval for direct pickup completion", async () => {
  const f = fixture({ status: "READY_FOR_DELIVERY", deliveryMethod: "PICKUP" });
  await assert.rejects(f.run(dispatch), errorWith(409, /delivery method/));
  await assert.rejects(f.run(pickup), errorWith(503, /Pickup completion/));
  f.integrations.pickupCompletion = "approved";
  const result = await f.run(pickup);
  assert.ok(f.committed.history[0].createdAt instanceof Date);
  assert.equal(result.deliveredAt, f.committed.history[0].createdAt.toISOString());
  assert.equal(f.committed.events.length, 1);

  const inconsistent = fixture({ status: "OUT_FOR_DELIVERY", deliveryMethod: "PICKUP" });
  await assert.rejects(inconsistent.run(delivery), errorWith(409, /delivery method/));
});

test("rejects backward, skipped, terminal, pre-confirmation and cancellation transitions", async () => {
  for (const [from, to] of [
    ["IN_PREPARATION", "CONFIRMED"], ["CONFIRMED", "READY_FOR_DELIVERY"],
    ["PENDING_REVIEW", "IN_PREPARATION"], ["QUOTED", "IN_PREPARATION"],
    ["DELIVERED", "OUT_FOR_DELIVERY"], ["CANCELLED", "IN_PREPARATION"],
    ["READY_FOR_DELIVERY", "CANCELLED"],
  ] as const) {
    const f = fixture({ status: from });
    await assert.rejects(f.run({ action: "advance", expectedStatus: from, targetStatus: to }),
      errorWith(409, /transition/));
    assert.equal(f.committed.history.length, 0);
    assert.equal(f.attempts.notifications, 0);
  }
});

test("rejects a stale or repeated advancement without running prerequisites again", async () => {
  const f = fixture();
  await assert.rejects(f.run(readiness), errorWith(409, /expected state/));
  await f.run(preparation);
  await assert.rejects(f.run(preparation), errorWith(409, /expected state/));
  assert.equal(f.attempts.reservationChecks, 1);
  assert.equal(f.committed.history.length, 1);
  assert.equal(f.committed.events.length, 1);
});

test("validates the request and ID before database access, and returns not found for absent orders", async () => {
  const f = fixture();
  for (const request of [
    null, [], {}, { ...preparation, action: "cancel" },
    { ...preparation, expectedStatus: "PAID" }, { ...preparation, targetStatus: undefined },
    { ...preparation, targetStatus: "UNKNOWN" }, { ...preparation, changedById: ownerId },
  ]) {
    await assert.rejects(f.run(request), InvalidOrderRequest);
  }
  await assert.rejects(f.run(preparation, "invalid"), InvalidOrderRequest);
  await assert.rejects(f.runWithoutPolicy(preparation), errorWith(503, /advancement policy/));
  assert.equal(f.attempts.transactions, 0);
  await assert.rejects(fixture(null).run(preparation), errorWith(404, /not found/));
});

test("requires an existing valid reservation before preparation", async () => {
  const f = fixture();
  delete f.integrations.verifyReservation;
  await assert.rejects(f.run(preparation), errorWith(503, /Inventory reservation/));
  f.integrations.verifyReservation = async () => "unsatisfied";
  await assert.rejects(f.run(preparation), errorWith(409, /Inventory reservation/));
  assert.equal(f.committed.updates.length, 0);
  assert.equal(f.attempts.notifications, 0);
});

test("requires a readiness policy and required usage adapter before marking ready", async () => {
  const f = fixture({ status: "IN_PREPARATION" });
  delete f.integrations.readiness;
  await assert.rejects(f.run(readiness), errorWith(503, /policy/));
  f.integrations.readiness = { preparedAt: "on-readiness", usage: "required" };
  delete f.integrations.finalizeOrVerifyUsage;
  await assert.rejects(f.run(readiness), errorWith(503, /usage finalization/));
  f.integrations.finalizeOrVerifyUsage = async () => "unsatisfied";
  await assert.rejects(f.run(readiness), errorWith(409, /Ingredient usage/));
  assert.equal(f.committed.updates.length, 0);
  assert.equal(f.attempts.notifications, 0);
  f.integrations.readiness.usage = "handled-elsewhere";
  const result = await f.run(readiness);
  assert.ok(f.committed.history[0].createdAt instanceof Date);
  assert.equal(result.preparedAt, f.committed.history[0].createdAt.toISOString());
  assert.equal(f.attempts.usage, 0);
});

test("checks the existing custom order handoff and reservation without reconfirming or reserving", async () => {
  const f = fixture({ orderType: "CUSTOM" });
  await assert.rejects(f.run(preparation), errorWith(503, /Custom order handoff/));
  f.integrations.verifyCustomHandoff = async () => "unsatisfied";
  await assert.rejects(f.run(preparation), errorWith(409, /Custom order handoff/));
  f.approveCustomHandoff();
  await f.run(preparation);
  await f.run(readiness);
  assert.equal(f.attempts.customChecks, 2);
  assert.equal(f.attempts.reservationChecks, 1);
  assert.equal(f.committed.usage, 1);
  assert.deepEqual(f.committed.updates[0].data, { status: "IN_PREPARATION" });
});

test("PickMe dispatch fails closed if the tracking policy or required verification is unavailable", async () => {
  const f = fixture({ status: "READY_FOR_DELIVERY" });
  delete f.integrations.pickMeDispatch;
  await assert.rejects(f.run(dispatch), errorWith(503, /dispatch policy/));
  f.integrations.pickMeDispatch = { tracking: "required" };
  await assert.rejects(f.run(dispatch), errorWith(503, /tracking integration/));
  f.integrations.pickMeDispatch.verifyTracking = async () => "unsatisfied";
  await assert.rejects(f.run(dispatch), errorWith(409, /tracking prerequisite/));
  assert.equal(f.committed.updates.length, 0);
  assert.equal(f.attempts.notifications, 0);
  f.integrations.pickMeDispatch.verifyTracking = async () => "satisfied";
  assert.equal((await f.run(dispatch)).status, "OUT_FOR_DELIVERY");
});

test("conditional claim conflicts prevent usage, history and notification handoff", async () => {
  const f = fixture({ status: "IN_PREPARATION" });
  f.conflict();
  await assert.rejects(f.run(readiness), errorWith(409, /changed during advancement/));
  assert.equal(f.attempts.usage, 0);
  assert.equal(f.committed.history.length, 0);
  assert.equal(f.attempts.notifications, 0);
});

test("aborts staged changes on history or handoff failure and maps serialization conflicts to 409", async () => {
  const history = fixture({ status: "IN_PREPARATION" });
  history.failHistory();
  await assert.rejects(history.run(readiness), /history failed/);
  assert.equal(history.attempts.usage, 1);
  assert.equal(history.attempts.notifications, 0);

  const handoff = fixture({ status: "IN_PREPARATION" });
  handoff.failHandoff();
  await assert.rejects(handoff.run(readiness), /handoff failed/);
  assert.equal(handoff.attempts.notifications, 1);

  const concurrent = fixture({ status: "IN_PREPARATION" });
  concurrent.serialConflict();
  await assert.rejects(concurrent.run(readiness), errorWith(409, /^Order advancement conflicted/));
  for (const f of [history, handoff, concurrent]) {
    assert.deepEqual(f.committed, { updates: [], history: [], events: [], usage: 0 });
  }
});
