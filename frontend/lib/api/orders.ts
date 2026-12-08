import { apiRequest } from "@/lib/api/client";
import type {
  CreateStandardOrderPayload,
  CreateStandardOrderResponse,
  OrderDetail,
  OrderListResponse,
} from "@/types/order";

export const createStandardOrder = (
  payload: CreateStandardOrderPayload,
): Promise<CreateStandardOrderResponse> =>
  apiRequest<CreateStandardOrderResponse>("/orders", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const listOrders = (query: {
  status?: string;
  orderType?: "STANDARD" | "CUSTOM";
  page?: number;
  pageSize?: number;
} = {}): Promise<OrderListResponse> => {
  const params = new URLSearchParams();
  if (query.status) params.set("status", query.status);
  if (query.orderType) params.set("orderType", query.orderType);
  if (query.page) params.set("page", String(query.page));
  if (query.pageSize) params.set("pageSize", String(query.pageSize));
  const suffix = params.size ? `?${params.toString()}` : "";
  return apiRequest<OrderListResponse>(`/orders${suffix}`);
};

export const getOrderDetails = (id: string): Promise<OrderDetail> =>
  apiRequest<OrderDetail>(`/orders/${encodeURIComponent(id)}`);
