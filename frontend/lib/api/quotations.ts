import { apiRequest } from "@/lib/api/client";
import type {
  CustomOrder,
  CustomOrderRequestPayload,
  IngredientOption,
  SaveQuotationPayload,
} from "@/types/quotation";

export const submitCustomOrder = (payload: CustomOrderRequestPayload) =>
  apiRequest<CustomOrder>("/quotations/requests", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const getMyCustomOrders = () =>
  apiRequest<CustomOrder[]>("/quotations/mine");

export const respondToQuotation = (
  quotationId: string,
  action: "ACCEPT" | "REJECT" | "REVISION",
  revisionMessage?: string,
) =>
  apiRequest<CustomOrder>(`/quotations/${quotationId}/respond`, {
    method: "PATCH",
    body: JSON.stringify({ action, revisionMessage }),
  });

export const getAdminCustomOrders = () =>
  apiRequest<CustomOrder[]>("/quotations/admin/requests");

export const getQuotationIngredients = () =>
  apiRequest<IngredientOption[]>("/quotations/admin/ingredients");

export const saveQuotation = (orderId: string, payload: SaveQuotationPayload) =>
  apiRequest<CustomOrder>(`/quotations/admin/orders/${orderId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });

export const sendQuotation = (quotationId: string) =>
  apiRequest<CustomOrder>(`/quotations/admin/${quotationId}/send`, {
    method: "POST",
  });

export const notifyCustomOrderFullPayment = (orderId: string) =>
  apiRequest<CustomOrder>(
    `/quotations/admin/orders/${encodeURIComponent(orderId)}/notify-full-payment`,
    {
      method: "POST",
    },
  );
