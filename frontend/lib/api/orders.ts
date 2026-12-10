import { getFirebaseAuth } from "@/lib/auth/firebase";
import { normalizeOrderFilters, validateOrderId, type CreateStandardOrderPayload, type CreateStandardOrderResponse, type OrderData, type OrderDetails, type OrderStatus, type OrderStatusActionResponse, type OrderType, type PaginatedOrders } from "@/types/order";
import { ApiError, apiRequest } from "./client";
import { createMockOrderData } from "./orders.mock";

function createOrderApi(allowMutations = false): OrderData {
  async function patch<T>(path: string, body: object): Promise<T> {
    if (!allowMutations) throw new ApiError(503, "Live order updates are not enabled");
    const user = getFirebaseAuth()?.currentUser;
    if (!user) throw new ApiError(401, "Authentication required");

    // An explicit token keeps the shared client's 401 retry off for writes.
    const tokenOverride = await user.getIdToken();
    return apiRequest<T>(path, { method: "PATCH", body: JSON.stringify(body), tokenOverride });
  }

  return {
    async listOrders(filters = {}) {
      const { status, orderType, q, page, pageSize } = normalizeOrderFilters(filters);
      const params = new URLSearchParams();
      if (status) params.set("status", status);
      if (orderType) params.set("orderType", orderType);
      if (q) params.set("q", q);
      if (page !== undefined) params.set("page", String(page));
      if (pageSize !== undefined) params.set("pageSize", String(pageSize));
      const search = params.toString();
      return apiRequest<PaginatedOrders>(search ? `/orders?${search}` : "/orders");
    },
    async getOrderDetails(id) {
      validateOrderId(id);
      return apiRequest<OrderDetails>(`/orders/${id}`);
    },
    async updateOrderStatus(id, request) {
      validateOrderId(id);
      return patch(`/orders/${id}/status`, request);
    },
    async updateTracking(id, request) {
      validateOrderId(id);
      return patch(`/orders/${id}/tracking`, request);
    },
  };
}

// Set NEXT_PUBLIC_ORDER_MOCK_MODE=true in frontend/.env.local and restart next dev.
// Order pages should stay behind the existing admin guard in both modes.
export const isOrderMockMode =
  process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_ORDER_MOCK_MODE === "true";

// Keep live mutations disabled until the owner routes and dependencies are approved.
export const orderData = isOrderMockMode ? createMockOrderData() : createOrderApi();

export const createStandardOrder = (
  payload: CreateStandardOrderPayload,
): Promise<CreateStandardOrderResponse> =>
  apiRequest<CreateStandardOrderResponse>("/orders", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const listOrders = (query: {
  status?: OrderStatus;
  orderType?: OrderType;
  page?: number;
  pageSize?: number;
} = {}): Promise<PaginatedOrders> => {
  const params = new URLSearchParams();
  if (query.status) params.set("status", query.status);
  if (query.orderType) params.set("orderType", query.orderType);
  if (query.page) params.set("page", String(query.page));
  if (query.pageSize) params.set("pageSize", String(query.pageSize));
  const suffix = params.size ? `?${params.toString()}` : "";
  return apiRequest<PaginatedOrders>(`/orders${suffix}`);
};

export const getOrderDetails = (id: string): Promise<OrderDetails> =>
  apiRequest<OrderDetails>(`/orders/${encodeURIComponent(id)}`);

export const confirmOrder = (
  id: string,
): Promise<Extract<OrderStatusActionResponse, { status: "CONFIRMED" }>> =>
  apiRequest<Extract<OrderStatusActionResponse, { status: "CONFIRMED" }>>(
    `/orders/${encodeURIComponent(id)}/status`,
    {
  method: "PATCH",
  body: JSON.stringify({ action: "confirm", expectedStatus: "PENDING_REVIEW" }),
    },
  );
