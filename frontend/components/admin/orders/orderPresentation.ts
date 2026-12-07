import { ApiError } from "@/lib/api/client";
import { formatLKR } from "@/lib/utils/currency";
import type { DeliveryMethod, OrderStatus } from "@/types/order";

export const QUEUE_STATUSES = [
  "PENDING_REVIEW", "CONFIRMED", "IN_PREPARATION", "READY_FOR_DELIVERY",
  "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED",
] as const;

export type QueueStatus = (typeof QUEUE_STATUSES)[number];

export const DELIVERY_STATUSES = ["READY_FOR_DELIVERY", "OUT_FOR_DELIVERY"] as const;

export const statusLabels: Record<OrderStatus, string> = {
  PENDING_REVIEW: "Pending Review",
  QUOTED: "Quoted",
  CONFIRMED: "Confirmed",
  IN_PREPARATION: "Preparing",
  READY_FOR_DELIVERY: "Ready",
  OUT_FOR_DELIVERY: "Dispatched",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export const deliveryLabels: Record<DeliveryMethod, string> = {
  PICKME_FLASH: "PickMe Flash",
  OWNER_DELIVERY: "Owner delivery",
  PICKUP: "Customer pickup",
};

export const labelValue = (value: string) =>
  value.toLowerCase().replaceAll("_", " ").replace(/^./, (first) => first.toUpperCase());

export const formatOrderMoney = (amount: string) => formatLKR(Number(amount));

const date = new Intl.DateTimeFormat("en-LK", { dateStyle: "medium", timeZone: "Asia/Colombo" });
const dateTime = new Intl.DateTimeFormat("en-LK", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo",
});

export function formatOrderDate(value: string | null, fallback: string, includeTime = false) {
  const timestamp = value ? Date.parse(value) : NaN;
  return Number.isFinite(timestamp) ? (includeTime ? dateTime : date).format(timestamp) : fallback;
}

export function safeTrackingHref(value: string | null): string | null {
  const authority = value && /^https:\/\/([^/?#]+)/i.exec(value)?.[1];
  if (!value || value.length > 2048 ||
    !authority || /[@%]/u.test(authority) || /[\s\\]/u.test(value) ||
    /%(?![\da-f]{2})/i.test(value) ||
    Array.from(value).some((character) => character < " " || character === "\x7f")) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password &&
      url.href.length <= 2048 ? url.href : null;
  } catch {
    return null;
  }
}

export function orderReadError(error: unknown, resource: "queue" | "details") {
  if (error instanceof ApiError) {
    switch (error.status) {
      case 400: return error.message;
      case 401: return "Your session has expired. Sign in again to view orders.";
      case 403: return "An owner account is required to view orders.";
      case 404: return resource === "queue"
        ? "The order management API is unavailable."
        : "This order could not be found. Choose another order or retry.";
      case 409: return "The order information changed. Retry to load the latest state.";
      case 503: return "The order service is temporarily unavailable.";
    }
  }
  return "Could not load order information. Please retry.";
}
