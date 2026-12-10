import assert from "node:assert/strict";
import test from "node:test";
import { OrderStatus, OrderType, Prisma } from "@prisma/client";
import { InvalidOrderRequest } from "../src/services/order.service.js";
import {
  OrderReviewError,
  reviewStandardOrder,
  type OrderReviewIntegrations,
} from "../src/services/orderReview.service.js";

const orderId = "c" + "a".repeat(24);
const ownerId = "c" + "b".repeat(24);
const confirm = { action: "confirm", expectedStatus: OrderStatus.PENDING_REVIEW };
const reject = { action: "reject", expectedStatus: OrderStatus.PENDING_REVIEW, reason: "  Date unavailable  " };
const standardOrder = {
  id: orderId,
  orderType: OrderType.STANDARD as OrderType,
  status: OrderStatus.PENDING_REVIEW as OrderStatus,
  totalAmount: new Prisma.Decimal("1000.00"),
  requestedDate: new Date("2026-12-20T00:00:00Z"),
  deliveryDate: null,
  items: [{ product: { isAvailable: true } }] as { product: { isAvailable: boolean } | null }[],
};

// This double stages writes so tests can distinguish attempts from committed state.
// It does not model PostgreSQL locking, isolation or Prisma's rollback implementation.
function fixture(initial: typeof standardOrder | null = standardOrder) {
  let order = initial;
  const committed = {
    history: [] as Prisma.OrderStatusHistoryUncheckedCreateInput[],
    reservations: 0,
    refunds: 0,
    notifications: 0,
    updates: [] as Prisma.OrderUpdateManyArgs[],
  };
  let conflict = false;
  let failNotification = false;
  let failRefund = false;
  let reservationAttempts = 0;
  let transactions = 0;

  async function $transaction(
    run: (tx: Prisma.TransactionClient) => Promise<unknown>,
    options: { isolationLevel: string },
  ) {
    transactions++;
    assert.equal(options.isolationLevel, Prisma.TransactionIsolationLevel.Serializable);
    const staged = { ...committed, history: [...committed.history], updates: [...committed.updates] };
    let nextOrder = order;
    const tx = {
      order: {
        findUnique: async (args: Prisma.OrderFindUniqueArgs) => {
          assert.deepEqual(args.where, { id: orderId });
          assert.deepEqual(args.select?.items, { select: { product: { select: { isAvailable: true } } } });
          return order;
        },
        updateMany: async (args: Prisma.OrderUpdateManyArgs) => {
          assert.deepEqual(args.where, { id: orderId, status: "PENDING_REVIEW", orderType: "STANDARD" });
          if (conflict) return { count: 0 };
          assert.ok(order);
          assert.ok(args.data.status === "CONFIRMED" || args.data.status === "CANCELLED");
          nextOrder = { ...order, status: args.data.status };
          staged.updates.push(args);
          return { count: 1 };
        },
      },
      orderStatusHistory: {
        create: async (args: { data: Prisma.OrderStatusHistoryUncheckedCreateInput }) => {
          staged.history.push(args.data);
          return { id: "history-1" };
        },
      },
      stageReservation() {
        reservationAttempts++;
        staged.reservations++;
      },
      stageRefund() {
        staged.refunds++;
      },
      stageNotification() {
        staged.notifications++;
      },
    };
    const result = await run(tx as unknown as Prisma.TransactionClient);
    order = nextOrder;
    Object.assign(committed, staged);
    return result;
  }

  type Staging = {
    stageReservation(): void;
    stageRefund(): void;
    stageNotification(): void;
  };
  const stage = (tx: Prisma.TransactionClient) => tx as unknown as Staging;
  const authorized: Required<Pick<OrderReviewIntegrations, "confirmation" | "rejection">> &
    OrderReviewIntegrations = {
    confirmation: {
      paymentWorkflow: "payment-first",
      checkDeliveryDate: async (tx, input) => {
        assert.equal(typeof stage(tx).stageReservation, "function");
        assert.equal(input.requestedDate, standardOrder.requestedDate);
        return "eligible";
      },
      checkPayment: async (tx, input) => {
        assert.equal(typeof stage(tx).stageReservation, "function");
        assert.equal(input.totalAmount.toFixed(2), "1000.00");
        return "eligible";
      },
      reserveIngredients: async (tx, id) => {
        assert.equal(id, orderId);
        stage(tx).stageReservation();
        return "reserved";
      },
    },
    rejection: {
      targetStatus: "CANCELLED",
      assessRefund: async () => "required",
      recordRefundHandoff: async (tx, event) => {
        assert.equal(event.status, "CANCELLED");
        assert.equal(event.historyId, "history-1");
        stage(tx).stageRefund();
        if (failRefund) throw new Error("refund handoff failed");
      },
    },
    recordNotificationHandoff: async (tx, event) => {
      assert.equal(event.historyId, "history-1");
      stage(tx).stageNotification();
      if (failNotification) throw new Error("notification handoff failed");
    },
  };
  const db = { $transaction } as unknown as NonNullable<Parameters<typeof reviewStandardOrder>[4]>;
  return {
    committed,
    authorized,
    review: (body: unknown, integrations = authorized as OrderReviewIntegrations, id = orderId) =>
      reviewStandardOrder(id, body, ownerId, integrations, db),
    conflict: () => { conflict = true; },
    failNotification: () => { failNotification = true; },
    failRefund: () => { failRefund = true; },
    reservationAttempts: () => reservationAttempts,
    transactions: () => transactions,
  };
}

function reviewError(status: OrderReviewError["status"], message: RegExp) {
  return (error: unknown) =>
    error instanceof OrderReviewError && error.status === status && message.test(error.message);
}

test("confirms a standard order once, with reservation, timestamp and owner-attributed history", async () => {
  const f = fixture();
  const result = await f.review(confirm);
  assert.equal(result.status, "CONFIRMED");
  const timestamp = f.committed.updates[0].data.confirmedAt;
  assert.ok(timestamp instanceof Date);
  assert.equal(result.confirmedAt, timestamp.toISOString());
  assert.deepEqual(f.committed.history, [{
    orderId, status: "CONFIRMED", changedById: ownerId, note: null, createdAt: timestamp,
  }]);
  await assert.rejects(f.review(confirm), reviewError(409, /expected review state/));
  assert.equal(f.committed.history.length, 1);
  assert.equal(f.committed.reservations, 1);
  assert.equal(f.reservationAttempts(), 1);
  assert.equal(f.committed.notifications, 1);
  assert.equal(f.committed.refunds, 0);
});

test("supports manual owner confirmation before payment without inventory reservation", async () => {
  const f = fixture();
  f.authorized.confirmation.paymentWorkflow = "owner-confirmation-first";
  delete f.authorized.confirmation.checkPayment;
  delete f.authorized.confirmation.reserveIngredients;

  const result = await f.review(confirm);

  assert.equal(result.status, "CONFIRMED");
  assert.equal(f.reservationAttempts(), 0);
  assert.equal(f.committed.updates[0].data.status, "CONFIRMED");
});

test("rejects a standard order once under the approved test policy and records its required refund handoff", async () => {
  const f = fixture();
  const result = await f.review(reject);
  assert.equal(result.status, "CANCELLED");
  const timestamp = f.committed.updates[0].data.cancelledAt;
  assert.ok(timestamp instanceof Date);
  assert.equal(result.cancelledAt, timestamp.toISOString());
  assert.deepEqual(f.committed.history, [{
    orderId, status: "CANCELLED", changedById: ownerId, note: "Date unavailable", createdAt: timestamp,
  }]);
  await assert.rejects(f.review(reject), reviewError(409, /expected review state/));
  assert.equal(f.committed.history.length, 1);
  assert.equal(f.committed.refunds, 1);
  assert.equal(f.committed.notifications, 1);
  assert.equal(f.committed.reservations, 0);
});

test("a rejection assessed as requiring no refund can commit without a refund writer", async () => {
  const f = fixture();
  f.authorized.rejection.assessRefund = async () => "not-required";
  delete f.authorized.rejection.recordRefundHandoff;
  delete f.authorized.recordNotificationHandoff;
  assert.equal((await f.review(reject)).status, "CANCELLED");
  assert.equal(f.committed.refunds, 0);
  assert.equal(f.committed.notifications, 0);
});

test("rejects malformed IDs, bodies, expected statuses, actions, reasons and injected owner IDs", async () => {
  const f = fixture();
  for (const body of [
    null, [], "confirm", {}, { ...confirm, action: "advance" }, { ...reject, action: "cancel" },
    { ...confirm, expectedStatus: "PAID" }, { ...confirm, changedById: ownerId },
    { ...confirm, reason: "Unauthorized field" }, { ...reject, reason: undefined },
    { ...reject, reason: " " }, { ...reject, reason: 5 }, { ...reject, reason: "x".repeat(501) },
  ]) {
    await assert.rejects(f.review(body), InvalidOrderRequest);
  }
  await assert.rejects(f.review(confirm, f.authorized, "invalid"), InvalidOrderRequest);
  assert.equal(f.transactions(), 0);
});

test("fails closed before opening a transaction when either review policy is absent", async () => {
  const f = fixture();
  for (const request of [confirm, reject]) {
    await assert.rejects(f.review(request, {}), reviewError(503, /policy/));
  }
  assert.equal(f.transactions(), 0);
});

test("denies custom orders, invalid current states and stale expected statuses; reports missing orders", async () => {
  const custom = fixture({ ...standardOrder, orderType: "CUSTOM" });
  for (const request of [confirm, reject]) {
    await assert.rejects(custom.review(request), reviewError(409, /Only standard/));
  }
  const confirmed = fixture({ ...standardOrder, status: "CONFIRMED" });
  await assert.rejects(confirmed.review({ ...confirm, expectedStatus: "CONFIRMED" }),
    reviewError(409, /expected review state/));
  const pending = fixture();
  await assert.rejects(pending.review({ ...confirm, expectedStatus: "CONFIRMED" }),
    reviewError(409, /expected review state/));
  const missing = fixture(null);
  await assert.rejects(missing.review(confirm), reviewError(404, /not found/));
  for (const f of [custom, confirmed, pending, missing]) assert.equal(f.committed.updates.length, 0);
});

test("blocks confirmation for unavailable or deleted products and ineligible delivery dates", async () => {
  const unavailable = fixture({ ...standardOrder, items: [{ product: { isAvailable: false } }] });
  await assert.rejects(unavailable.review(confirm), reviewError(409, /product is unavailable/));
  const missing = fixture({ ...standardOrder, items: [{ product: null }] });
  await assert.rejects(missing.review(confirm), reviewError(409, /missing catalogue product/));
  const date = fixture();
  date.authorized.confirmation.checkDeliveryDate = async () => "ineligible";
  await assert.rejects(date.review(confirm), reviewError(409, /delivery date/));
  for (const f of [unavailable, missing, date]) {
    assert.equal(f.committed.updates.length, 0);
    assert.equal(f.reservationAttempts(), 0);
  }
});

test("blocks payment-first confirmation when payment is ineligible or unavailable", async () => {
  const f = fixture();
  f.authorized.confirmation.checkPayment = async () => "ineligible";
  await assert.rejects(f.review(confirm), reviewError(409, /payment is not eligible/));
  f.authorized.confirmation.checkPayment = async () => "unavailable";
  await assert.rejects(f.review(confirm), reviewError(503, /Payment eligibility/));
  delete f.authorized.confirmation.checkPayment;
  await assert.rejects(f.review(confirm), reviewError(503, /Payment eligibility/));
  assert.equal(f.committed.updates.length, 0);
  assert.equal(f.reservationAttempts(), 0);
});

test("requires an authoritative refund assessment and a writer for a required refund", async () => {
  const f = fixture();
  delete f.authorized.rejection.recordRefundHandoff;
  await assert.rejects(f.review(reject), reviewError(503, /refund handoff/));
  delete f.authorized.rejection.assessRefund;
  await assert.rejects(f.review(reject), reviewError(503, /refund assessment/));
  assert.equal(f.committed.updates.length, 0);
  assert.equal(f.committed.history.length, 0);
});

test("does not reserve, append history or hand off notifications after a conditional update conflict", async () => {
  const f = fixture();
  f.conflict();
  await assert.rejects(f.review(confirm), reviewError(409, /changed during review/));
  assert.equal(f.reservationAttempts(), 0);
  assert.equal(f.committed.history.length, 0);
  assert.equal(f.committed.notifications, 0);
});

test("maps Prisma serialization conflicts to a safe review conflict", async () => {
  const f = fixture();
  const db = {
    $transaction: async () => {
      throw new Prisma.PrismaClientKnownRequestError("Internal database detail", {
        code: "P2034", clientVersion: Prisma.prismaVersion.client,
      });
    },
  };
  await assert.rejects(
    reviewStandardOrder(orderId, confirm, ownerId, f.authorized, db),
    reviewError(409, /^Order review conflicted with another update$/),
  );
});

test("aborts the transaction on insufficient stock or a failed durable handoff", async () => {
  const stock = fixture();
  stock.authorized.confirmation.reserveIngredients = async () => "insufficient";
  await assert.rejects(stock.review(confirm), reviewError(409, /Insufficient/));
  stock.authorized.confirmation.reserveIngredients = async () => "unavailable";
  await assert.rejects(stock.review(confirm), reviewError(503, /Inventory reservation/));
  const notifications = fixture();
  notifications.failNotification();
  await assert.rejects(notifications.review(confirm), /notification handoff failed/);
  assert.equal(notifications.reservationAttempts(), 1);
  const refund = fixture();
  refund.failRefund();
  await assert.rejects(refund.review(reject), /refund handoff failed/);
  for (const f of [stock, notifications, refund]) {
    assert.deepEqual(f.committed, {
      history: [], reservations: 0, refunds: 0, notifications: 0, updates: [],
    });
  }
});
