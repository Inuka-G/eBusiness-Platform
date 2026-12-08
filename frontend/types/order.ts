import { ApiError } from "@/lib/api/client";
import type { PaymentStatus } from "./payment";

export type { PaymentStatus } from "./payment";

export const ORDER_TYPES = ["STANDARD", "CUSTOM"] as const;
export const ORDER_STATUSES = [
  "PENDING_REVIEW",
  "QUOTED",
  "CONFIRMED",
  "IN_PREPARATION",
  "READY_FOR_DELIVERY",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
] as const;

export type OrderType = (typeof ORDER_TYPES)[number];
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type PaymentMethod = "CASH" | "BANK_TRANSFER" | "CARD" | "ONLINE";
export type DeliveryMethod = "PICKME_FLASH" | "OWNER_DELIVERY" | "PICKUP";

export interface OrderCustomer {
  name: string;
  email: string | null;
  phone: string | null;
}

export interface OrderItem {
  id: string;
  itemName: string;
  quantity: number;
  unitPrice: string;
  subtotal: string;
  notes: string | null;
}

export interface OrderPaymentRecord {
  status: PaymentStatus;
  amount: string;
  method: PaymentMethod;
  paidAt: string | null;
}

export interface OrderStatusHistoryEntry {
  id: string;
  status: OrderStatus;
  note: string | null;
  changedById: string | null;
  createdAt: string;
}

export interface OrderLifecycleTimestamps {
  confirmedAt: string | null;
  preparedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
}

export interface OrderSummary {
  id: string;
  orderNumber: string;
  orderType: OrderType;
  status: OrderStatus;
  customer: Pick<OrderCustomer, "name">;
  requestedDate: string | null;
  deliveryDate: string | null;
  deliveryMethod: DeliveryMethod;
  totalAmount: string;
  createdAt: string;
  paymentRecords: OrderPaymentRecord[];
}

export interface OrderDetails extends OrderSummary, OrderLifecycleTimestamps {
  customer: OrderCustomer;
  deliveryAddress: string | null;
  deliveryPhone: string | null;
  deliveryNotes: string | null;
  customerNotes: string | null;
  ownerNotes: string | null;
  subtotal: string;
  discountAmount: string;
  deliveryFee: string;
  updatedAt: string;
  pickMeTrackingUrl: string | null;
  items: OrderItem[];
  statusHistory: OrderStatusHistoryEntry[];
}

export interface OrderListFilters {
  status?: OrderStatus;
  orderType?: OrderType;
  q?: string;
  page?: number;
  pageSize?: number;
}

export interface OrderPagination {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface PaginatedOrders {
  items: OrderSummary[];
  pagination: OrderPagination;
}

export type OrderStatusActionRequest = { expectedStatus: OrderStatus } & (
  | { action: "confirm" }
  | { action: "reject" | "cancel"; reason: string }
  | { action: "advance"; targetStatus: OrderStatus }
);

export type OrderStatusActionResponse = { id: string } & (
  | { status: "CONFIRMED"; confirmedAt: string }
  | { status: "CANCELLED"; cancelledAt: string }
  | { status: "READY_FOR_DELIVERY"; preparedAt: string }
  | { status: "DELIVERED"; deliveredAt: string }
  | { status: "IN_PREPARATION" | "OUT_FOR_DELIVERY" }
);

export interface TrackingUpdateRequest {
  url: string;
}

export interface TrackingUpdateResponse {
  id: string;
  pickMeTrackingUrl: string;
  updatedAt: string;
}

export interface OrderData {
  listOrders(filters?: OrderListFilters): Promise<PaginatedOrders>;
  getOrderDetails(id: string): Promise<OrderDetails>;
  updateOrderStatus(id: string, request: OrderStatusActionRequest): Promise<OrderStatusActionResponse>;
  updateTracking(id: string, request: TrackingUpdateRequest): Promise<TrackingUpdateResponse>;
}

export const DEFAULT_ORDER_PAGE_SIZE = 20;
export const MAX_ORDER_REASON_LENGTH = 500;
export const MAX_TRACKING_URL_LENGTH = 2048;

export function parseOrderReason(value: unknown): string {
  if (typeof value !== "string" || !value.trim() ||
    value.length > MAX_ORDER_REASON_LENGTH || value.includes("\0")) {
    throw new ApiError(400, "Reason must be non-blank text of at most 500 characters");
  }
  return value.trim();
}

export function safeTrackingHref(value: string | null): string | null {
  const authority = value && /^https:\/\/([^/?#]+)/i.exec(value)?.[1];
  if (!value || value.length > MAX_TRACKING_URL_LENGTH ||
    !authority || /[@%]/u.test(authority) || /[\s\\]/u.test(value) ||
    /%(?![\da-f]{2})/i.test(value) ||
    Array.from(value).some((character) => character < " " || character === "\x7f")) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password &&
      url.href.length <= MAX_TRACKING_URL_LENGTH ? url.href : null;
  } catch {
    return null;
  }
}

export function validateOrderId(id: string): void {
  if (typeof id !== "string" || id.length !== 25 || !/^c[a-z0-9]{24}$/.test(id)) {
    throw new ApiError(400, "Invalid order ID");
  }
}

export function normalizeOrderFilters(filters: OrderListFilters) {
  const { status, orderType, q, page, pageSize } = filters;
  if (status !== undefined && !ORDER_STATUSES.includes(status)) {
    throw new ApiError(400, "Invalid status");
  }
  if (orderType !== undefined && !ORDER_TYPES.includes(orderType)) {
    throw new ApiError(400, "Invalid orderType");
  }
  if (page !== undefined && (!Number.isSafeInteger(page) || page < 1)) {
    throw new ApiError(400, "page must be a positive integer");
  }
  if (pageSize !== undefined && (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 50)) {
    throw new ApiError(400, "pageSize must be a positive integer of at most 50");
  }
  const offset = ((page ?? 1) - 1) * (pageSize ?? DEFAULT_ORDER_PAGE_SIZE);
  if (!Number.isSafeInteger(offset)) throw new ApiError(400, "page is too large");
  if (q !== undefined && (typeof q !== "string" || q.length > 100 ||
    Array.from(q).some((character) => character < " " || character === "\x7f" || character === "\ufffd"))) {
    throw new ApiError(400, "q must be text of at most 100 characters");
  }
  return { status, orderType, q: q?.trim() || undefined, page, pageSize, offset };
}

export type StandardDeliveryArea =
  | "Dalugama"
  | "Kelaniya"
  | "Kiribathgoda"
  | "Makola"
  | "Kadawatha";

export type StandardDeliveryMethod =
  | "PICKME_FLASH"
  | "OWNER_DELIVERY"
  | "PICKUP";

export type StandardPaymentMethod = "ONLINE" | "BANK_TRANSFER" | "CASH";

export interface CreateStandardOrderPayload {
  items: { productId: string; quantity: number }[];
  deliveryArea: StandardDeliveryArea;
  deliveryAddress: string;
  deliveryPhone: string;
  deliveryDate: string;
  deliveryMethod: StandardDeliveryMethod;
  deliveryNotes?: string;
  paymentMethod: StandardPaymentMethod;
}

export interface CreateStandardOrderResponse {
  id: string;
  orderNumber: string;
  status: "PENDING_REVIEW";
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  createdAt: string;
  paymentMethod: StandardPaymentMethod;
}

export type OrderStatus =
  | "PENDING_REVIEW"
  | "QUOTED"
  | "CONFIRMED"
  | "IN_PREPARATION"
  | "READY_FOR_DELIVERY"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export interface OrderPaymentRecord {
  status: string;
  amount: string;
  method: string;
  paidAt: string | null;
}

export interface OrderSummary {
  id: string;
  orderNumber: string;
  orderType: "STANDARD" | "CUSTOM";
  status: OrderStatus;
  customer: { name: string };
  requestedDate: string | null;
  deliveryDate: string | null;
  deliveryMethod: string;
  totalAmount: string;
  createdAt: string;
  paymentRecords: OrderPaymentRecord[];
}

export interface OrderListResponse {
  items: OrderSummary[];
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
}

export interface OrderDetail extends OrderSummary {
  pickMeTrackingUrl: string | null;
  customer: { name: string; email: string | null; phone: string | null };
  deliveryAddress: string | null;
  deliveryPhone: string | null;
  deliveryNotes: string | null;
  customerNotes: string | null;
  ownerNotes: string | null;
  subtotal: string;
  discountAmount: string;
  deliveryFee: string;
  confirmedAt: string | null;
  preparedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  updatedAt: string;
  items: {
    id: string;
    itemName: string;
    quantity: number;
    unitPrice: string;
    subtotal: string;
    notes: string | null;
  }[];
  statusHistory: {
    id: string;
    status: OrderStatus;
    note: string | null;
    createdAt: string;
    changedById: string | null;
  }[];
}
