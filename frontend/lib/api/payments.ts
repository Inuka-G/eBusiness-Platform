import { apiRequest } from "@/lib/api/client";
import type {
  AdminPaymentsQuery,
  AdminPaymentsResponse,
  ConfirmClientPaymentRequest,
  CreatePaymentSessionRequest,
  CreatePaymentSessionResponse,
  CustomerCheckoutOrderSummary,
  OrderPaymentStatusResponse,
} from "@/types/payment";

export const createPaymentSession = (
  payload: CreatePaymentSessionRequest,
): Promise<CreatePaymentSessionResponse> => {
  return apiRequest<CreatePaymentSessionResponse>("/payments/create", {
    method: "POST",
    body: JSON.stringify(payload),
  });
};

export const confirmClientPayment = (
  payload: ConfirmClientPaymentRequest,
): Promise<OrderPaymentStatusResponse> => {
  return apiRequest<OrderPaymentStatusResponse>("/payments/confirm", {
    method: "POST",
    body: JSON.stringify(payload),
  });
};

export const getPaymentStatus = (
  orderId: string,
): Promise<OrderPaymentStatusResponse> => {
  return apiRequest<OrderPaymentStatusResponse>(
    `/payments/status/${encodeURIComponent(orderId)}`,
    {
      method: "GET",
    },
  );
};

export const listCustomerPaymentOrders = (): Promise<
  CustomerCheckoutOrderSummary[]
> => {
  return apiRequest<CustomerCheckoutOrderSummary[]>("/payments/orders", {
    method: "GET",
  });
};

export const createDemoCheckoutOrder =
  (): Promise<CustomerCheckoutOrderSummary> => {
    return apiRequest<CustomerCheckoutOrderSummary>("/payments/demo-order", {
      method: "POST",
    });
  };

export const listAdminPayments = (
  query: AdminPaymentsQuery = {},
): Promise<AdminPaymentsResponse> => {
  const params = new URLSearchParams();
  if (query.status && query.status !== "ALL") params.set("status", query.status);
  if (query.method && query.method !== "ALL") params.set("method", query.method);
  if (query.q?.trim()) params.set("q", query.q.trim());
  if (query.page !== undefined) params.set("page", String(query.page));
  if (query.pageSize !== undefined) params.set("pageSize", String(query.pageSize));
  const suffix = params.toString();
  return apiRequest<AdminPaymentsResponse>(
    suffix ? `/payments/admin?${suffix}` : "/payments/admin",
    {
      method: "GET",
    },
  );
};
