import {
  DEFAULT_ORDER_PAGE_SIZE,
  ORDER_STATUSES,
  normalizeOrderFilters,
  parseOrderReason,
  safeTrackingHref,
  validateOrderId,
  type DeliveryMethod,
  type OrderData,
  type OrderDetails,
  type OrderPaymentRecord,
  type OrderStatus,
  type OrderStatusActionRequest,
  type OrderStatusActionResponse,
  type OrderSummary,
  type OrderType,
  type TrackingUpdateRequest,
} from "@/types/order";
import { ApiError } from "./client";

const syntheticTrackingHost = "pickme.example";
const syntheticLink = (key: string) => `https://${syntheticTrackingHost}/tracking/${key}`;
const cancellationStages: readonly OrderStatus[] = ["CONFIRMED", "IN_PREPARATION", "READY_FOR_DELIVERY"];

interface Fixture {
  key: number;
  name: string;
  method: DeliveryMethod;
  type?: OrderType;
  history: readonly OrderStatus[];
  payments: readonly OrderPaymentRecord["status"][];
  eligibleForConfirmation?: boolean;
  customHandoff?: boolean;
  tracking?: boolean;
}

// Demo policies: only fixture 1 can confirm, fixture 4 has a verified custom
// handoff, pickup can complete from readiness, and PickMe dispatch needs a link.
// All supported cancellation stages and both tracking-edit stages are enabled.
const fixtures: readonly Fixture[] = [
  { key: 1, name: "Mira Sample", method: "PICKME_FLASH", history: [], payments: ["PAID", "FAILED"], eligibleForConfirmation: true },
  { key: 2, name: "Ishan Sample", method: "PICKUP", history: [], payments: ["PARTIAL", "PENDING"] },
  { key: 3, name: "Nila Sample", method: "OWNER_DELIVERY", history: ["CONFIRMED"], payments: ["PAID"] },
  { key: 4, name: "Ravi Sample", method: "PICKME_FLASH", type: "CUSTOM", history: ["QUOTED", "CONFIRMED"], payments: ["PAID"], customHandoff: true },
  { key: 5, name: "Tara Sample", method: "OWNER_DELIVERY", history: ["CONFIRMED", "IN_PREPARATION"], payments: ["PAID"] },
  { key: 6, name: "Leah Sample", method: "PICKME_FLASH", history: ["CONFIRMED", "IN_PREPARATION", "READY_FOR_DELIVERY"], payments: ["PAID"] },
  { key: 7, name: "Noah Sample", method: "PICKUP", history: ["CONFIRMED", "IN_PREPARATION", "READY_FOR_DELIVERY"], payments: ["PAID"] },
  { key: 8, name: "Asha Sample", method: "PICKME_FLASH", history: ["CONFIRMED", "IN_PREPARATION", "READY_FOR_DELIVERY", "OUT_FOR_DELIVERY"], payments: ["PAID"], tracking: true },
  { key: 9, name: "Dev Sample", method: "PICKUP", history: ["CONFIRMED", "IN_PREPARATION", "READY_FOR_DELIVERY", "DELIVERED"], payments: ["PAID"] },
  { key: 10, name: "Ira Sample", method: "OWNER_DELIVERY", history: ["CANCELLED"], payments: ["CANCELLED", "REFUNDED"] },
];

const fixtureId = (key: number) => `c${String(key).padStart(24, "0")}`;

function buildOrder(fixture: Fixture): OrderDetails {
  const { key, name, method, type = "STANDARD" } = fixture;
  const id = fixtureId(key);
  const pickup = method === "PICKUP";
  const at = (hour: number) => new Date(Date.UTC(2026, 11, 6, hour, 30 - key)).toISOString();
  const statusHistory = (["PENDING_REVIEW", ...fixture.history] as const).map((status, index) => ({
    id: `${id}-history-${index}`,
    status,
    note: status === "CANCELLED" ? "Customer requested a different date" : null,
    changedById: null,
    createdAt: at(index),
  }));
  const lastChange = statusHistory[statusHistory.length - 1];
  const changedAt = (status: OrderStatus) =>
    statusHistory.find((entry) => entry.status === status)?.createdAt ?? null;
  const deliveryFee = pickup ? 0 : 250;
  const totalAmount = (2700 + deliveryFee).toFixed(2);
  return {
    id,
    orderNumber: `DEMO-${1010 + key}`,
    orderType: type,
    status: lastChange.status,
    customer: { name, email: pickup ? null : `customer${key}@example.invalid`, phone: null },
    requestedDate: key === 2 ? null : at(10),
    deliveryDate: changedAt("CONFIRMED") ? at(11) : null,
    deliveryMethod: method,
    deliveryAddress: pickup ? null : `${key} Example Lane, Demo Town`,
    deliveryPhone: null,
    deliveryNotes: pickup ? null : "Leave at the reception desk",
    customerNotes: key % 2 ? "Please pack the items separately" : null,
    ownerNotes: key === 5 ? "Use the blue ribbon" : null,
    subtotal: "2700.00",
    discountAmount: "0.00",
    deliveryFee: deliveryFee.toFixed(2),
    totalAmount,
    items: [
      { id: `${id}-1`, itemName: type === "CUSTOM" ? "Custom buttercream cake" : "Chocolate loaf", quantity: 1, unitPrice: "1850.00", subtotal: "1850.00", notes: null },
      { id: `${id}-2`, itemName: "Vanilla cupcakes", quantity: 2, unitPrice: "425.00", subtotal: "850.00", notes: "Pack separately" },
    ],
    paymentRecords: fixture.payments.map((status) => ({
      status,
      amount: status === "PARTIAL" ? "1000.00" : totalAmount,
      method: pickup ? "BANK_TRANSFER" : "ONLINE",
      paidAt: status === "PAID" || status === "PARTIAL" || status === "REFUNDED" ? at(1) : null,
    })),
    statusHistory,
    confirmedAt: changedAt("CONFIRMED"),
    preparedAt: changedAt("READY_FOR_DELIVERY"),
    deliveredAt: changedAt("DELIVERED"),
    cancelledAt: changedAt("CANCELLED"),
    pickMeTrackingUrl: fixture.tracking ? syntheticLink(String(key)) : null,
    createdAt: at(0),
    updatedAt: lastChange.createdAt,
  };
}

function summarize(order: OrderDetails): OrderSummary {
  const { id, orderNumber, orderType, status, customer, requestedDate, deliveryDate, deliveryMethod,
    totalAmount, createdAt, paymentRecords } = order;
  return { id, orderNumber, orderType, status, customer: { name: customer.name }, requestedDate,
    deliveryDate, deliveryMethod, totalAmount, createdAt, paymentRecords };
}

function validateAction(request: OrderStatusActionRequest): string | null {
  if (!request || typeof request !== "object" || Array.isArray(request)) {
    throw new ApiError(400, "Expected an order status request object");
  }
  const { action, expectedStatus } = request;
  if (!ORDER_STATUSES.includes(expectedStatus)) throw new ApiError(400, "Invalid expectedStatus");
  const fields = ["action", "expectedStatus"];
  let reason: string | null = null;
  switch (action) {
    case "confirm":
      break;
    case "advance":
      fields.push("targetStatus");
      if (!ORDER_STATUSES.includes(request.targetStatus)) throw new ApiError(400, "Invalid targetStatus");
      break;
    case "reject":
    case "cancel":
      fields.push("reason");
      reason = parseOrderReason(request.reason);
      break;
    default:
      throw new ApiError(400, "Invalid order action");
  }
  if (Object.keys(request).some((field) => !fields.includes(field))) {
    throw new ApiError(400, "Unexpected order status field");
  }
  return reason;
}

function nextDemoStatus(order: OrderDetails): "IN_PREPARATION" | "READY_FOR_DELIVERY" | "OUT_FOR_DELIVERY" | "DELIVERED" | undefined {
  switch (order.status) {
    case "CONFIRMED": return "IN_PREPARATION";
    case "IN_PREPARATION": return "READY_FOR_DELIVERY";
    case "READY_FOR_DELIVERY": return order.deliveryMethod === "PICKUP" ? "DELIVERED" : "OUT_FOR_DELIVERY";
    case "OUT_FOR_DELIVERY": return order.deliveryMethod === "PICKUP" ? undefined : "DELIVERED";
  }
}

export function getDemoOrderPolicy(order: OrderDetails) {
  const fixture = fixtures.find(({ key }) => fixtureId(key) === order.id);
  const nextStatus = nextDemoStatus(order);
  return {
    nextStatus,
    confirmationEligible: fixture?.eligibleForConfirmation === true,
    hasCustomHandoff: order.orderType === "STANDARD" || fixture?.customHandoff === true,
    dispatchNeedsLink: nextStatus === "OUT_FOR_DELIVERY" &&
      order.deliveryMethod === "PICKME_FLASH" && !order.pickMeTrackingUrl,
    canCancel: cancellationStages.includes(order.status),
    canEditTracking: order.deliveryMethod === "PICKME_FLASH" &&
      (order.status === "READY_FOR_DELIVERY" || order.status === "OUT_FOR_DELIVERY"),
  };
}

function advance(order: OrderDetails, target: OrderStatus, now: string): OrderStatusActionResponse {
  const { id } = order;
  const { nextStatus, dispatchNeedsLink } = getDemoOrderPolicy(order);
  if (!nextStatus || target !== nextStatus) {
    throw new ApiError(409, "Order transition is not allowed for this state and delivery method");
  }
  if (dispatchNeedsLink) throw new ApiError(409, "Add a demo PickMe tracking link before dispatch");
  if (nextStatus === "READY_FOR_DELIVERY") return { id, status: nextStatus, preparedAt: now };
  if (nextStatus === "DELIVERED") return { id, status: nextStatus, deliveredAt: now };
  return { id, status: nextStatus };
}

function parseTrackingUrl(request: TrackingUpdateRequest): string {
  if (!request || typeof request !== "object" || Array.isArray(request) ||
    Object.keys(request).length !== 1 || typeof request.url !== "string") {
    throw new ApiError(400, "Expected a request containing only the tracking URL");
  }
  return validateDemoTrackingUrl(request.url);
}

export function validateDemoTrackingUrl(value: string): string {
  const href = safeTrackingHref(value.trim());
  if (!href) throw new ApiError(400, "Enter an absolute HTTPS URL of at most 2,048 characters without credentials");
  const url = new URL(href);
  if (url.hostname !== syntheticTrackingHost || url.port) {
    throw new ApiError(400, `Use an HTTPS demo tracking link on ${syntheticTrackingHost}`);
  }
  return url.href;
}

export function createMockOrderData(): OrderData {
  const orders = new Map(fixtures.map((fixture) => [fixtureId(fixture.key), buildOrder(fixture)]));

  function getOrder(id: string) {
    validateOrderId(id);
    const order = orders.get(id);
    if (!order) throw new ApiError(404, "Order not found");
    return order;
  }

  function requireCustomHandoff(order: OrderDetails) {
    if (!getDemoOrderPolicy(order).hasCustomHandoff) {
      throw new ApiError(409, "Custom order handoff is unavailable");
    }
  }

  return {
    async listOrders(filters = {}) {
      const { status, orderType, q, offset, page = 1, pageSize = DEFAULT_ORDER_PAGE_SIZE } = normalizeOrderFilters(filters);
      const query = q?.toLowerCase();
      const filtered = [...orders.values()].filter((order) =>
        (!status || order.status === status) && (!orderType || order.orderType === orderType) &&
        (!query || order.orderNumber.toLowerCase().includes(query) || order.customer.name.toLowerCase().includes(query)),
      ).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
      return {
        items: structuredClone(filtered.slice(offset, offset + pageSize).map(summarize)),
        pagination: { page, pageSize, totalItems: filtered.length, totalPages: Math.ceil(filtered.length / pageSize) },
      };
    },
    async getOrderDetails(id) {
      return structuredClone(getOrder(id));
    },
    async updateOrderStatus(id, request) {
      validateOrderId(id);
      const note = validateAction(request);
      const order = getOrder(id);
      if (order.status !== request.expectedStatus) throw new ApiError(409, "Order is no longer in the expected state");
      const now = new Date().toISOString();
      let result: OrderStatusActionResponse;
      switch (request.action) {
        case "confirm":
        case "reject":
          if (order.orderType !== "STANDARD" || order.status !== "PENDING_REVIEW") {
            throw new ApiError(409, "Only pending standard orders can be reviewed");
          }
          if (request.action === "confirm" && !getDemoOrderPolicy(order).confirmationEligible) {
            throw new ApiError(409, "Order payment is not eligible in this demo scenario");
          }
          result = request.action === "confirm"
            ? { id, status: "CONFIRMED", confirmedAt: now }
            : { id, status: "CANCELLED", cancelledAt: now };
          break;
        case "cancel":
          if (!getDemoOrderPolicy(order).canCancel) throw new ApiError(409, "Order cannot be cancelled in its current state");
          requireCustomHandoff(order);
          result = { id, status: "CANCELLED", cancelledAt: now };
          break;
        case "advance":
          requireCustomHandoff(order);
          result = advance(order, request.targetStatus, now);
          break;
      }
      orders.set(id, {
        ...order,
        ...result,
        updatedAt: now,
        statusHistory: [...order.statusHistory, {
          id: `${id}-history-${order.statusHistory.length}`,
          status: result.status,
          note,
          changedById: null,
          createdAt: now,
        }],
      });
      return result;
    },
    async updateTracking(id, request) {
      validateOrderId(id);
      const url = parseTrackingUrl(request);
      const order = getOrder(id);
      if (!getDemoOrderPolicy(order).canEditTracking) {
        throw new ApiError(409, "Tracking edits are not available for this order");
      }
      requireCustomHandoff(order);
      const updatedAt = order.pickMeTrackingUrl === url ? order.updatedAt : new Date().toISOString();
      if (order.pickMeTrackingUrl !== url) orders.set(id, { ...order, pickMeTrackingUrl: url, updatedAt });
      return { id, pickMeTrackingUrl: url, updatedAt };
    },
  };
}
