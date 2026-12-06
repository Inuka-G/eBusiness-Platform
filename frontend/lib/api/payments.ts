import { apiRequest } from "@/lib/api/client";
import type {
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
