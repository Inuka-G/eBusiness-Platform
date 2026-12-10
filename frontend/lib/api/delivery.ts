import { apiRequest } from "@/lib/api/client";
import type {
  ConfirmDeliveredResponse,
  PaidDeliveryOrdersQuery,
  PaidDeliveryOrdersResponse,
} from "@/types/delivery";

export const listPaidDeliveryOrders = (
  query: PaidDeliveryOrdersQuery = {},
): Promise<PaidDeliveryOrdersResponse> => {
  const params = new URLSearchParams();
  if (query.deliveryStatus && query.deliveryStatus !== "ALL") {
    params.set("deliveryStatus", query.deliveryStatus);
  }
  if (query.deliveryMethod && query.deliveryMethod !== "ALL") {
    params.set("deliveryMethod", query.deliveryMethod);
  }
  if (query.q?.trim()) {
    params.set("q", query.q.trim());
  }
  if (query.page !== undefined) {
    params.set("page", String(query.page));
  }
  if (query.pageSize !== undefined) {
    params.set("pageSize", String(query.pageSize));
  }
  const suffix = params.toString();
  return apiRequest<PaidDeliveryOrdersResponse>(
    suffix ? `/delivery/orders?${suffix}` : "/delivery/orders",
    { method: "GET" },
  );
};

export const confirmOrderDelivered = (
  orderId: string,
): Promise<ConfirmDeliveredResponse> =>
  apiRequest<ConfirmDeliveredResponse>(
    `/delivery/orders/${encodeURIComponent(orderId)}/confirm-delivered`,
    { method: "PATCH" },
  );
