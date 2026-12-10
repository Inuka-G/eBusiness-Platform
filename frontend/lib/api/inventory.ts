import { apiRequest } from "@/lib/api/client";
import type {
  AvailabilityCheckResponse,
  CancelOrderStockPayload,
  CancelOrderStockResponse,
  CheckAvailabilityPayload,
  CreateIngredientPayload,
  CreateStockPurchasePayload,
  DeductOrderUsagePayload,
  DeductOrderUsageResponse,
  IngredientBatchesResponse,
  IngredientDetails,
  IngredientSummary,
  InventoryOrderOption,
  LowStockAlertsResponse,
  ManualStockAdjustmentPayload,
  ManualStockAdjustmentResponse,
  OrderInventoryCard,
  OrderInventoryDetailResponse,
  OrderReservationsResponse,
  ProductRecipeResponse,
  RecordStockPurchaseResponse,
  ReserveOrderStockPayload,
  ReserveOrderStockResponse,
  SaveProductRecipePayload,
  StockBatchSummary,
  StockMovementFilters,
  StockMovementItem,
  UpdateIngredientPayload,
} from "@/types/inventory";

const buildQueryString = (
  params: Record<string, string | number | boolean | undefined>,
): string => {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") {
      searchParams.set(key, String(value));
    }
  }
  const query = searchParams.toString();
  return query ? `?${query}` : "";
};

export const getIngredients = (filters?: {
  search?: string;
  lowStockOnly?: boolean;
}): Promise<IngredientSummary[]> => {
  const query = buildQueryString({
    search: filters?.search,
    lowStockOnly: filters?.lowStockOnly ? "true" : undefined,
  });
  return apiRequest<IngredientSummary[]>(`/inventory/ingredients${query}`);
};

export const getIngredientById = (
  id: string,
  includeDepleted = false,
): Promise<IngredientDetails> => {
  const query = buildQueryString({
    includeDepleted: includeDepleted ? "true" : undefined,
  });
  return apiRequest<IngredientDetails>(
    `/inventory/ingredients/${encodeURIComponent(id)}${query}`,
  );
};

export const createIngredient = (
  payload: CreateIngredientPayload,
): Promise<IngredientSummary> => {
  return apiRequest<IngredientSummary>("/inventory/ingredients", {
    method: "POST",
    body: JSON.stringify(payload),
  });
};

export const updateIngredient = (
  id: string,
  payload: UpdateIngredientPayload,
): Promise<IngredientSummary> => {
  return apiRequest<IngredientSummary>(
    `/inventory/ingredients/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
};

export const getIngredientBatches = (
  id: string,
  includeDepleted = false,
): Promise<IngredientBatchesResponse> => {
  const query = buildQueryString({
    includeDepleted: includeDepleted ? "true" : undefined,
  });
  return apiRequest<IngredientBatchesResponse>(
    `/inventory/ingredients/${encodeURIComponent(id)}/batches${query}`,
  );
};

export const recordStockPurchase = (
  payload: CreateStockPurchasePayload,
): Promise<RecordStockPurchaseResponse> => {
  return apiRequest<RecordStockPurchaseResponse>("/inventory/purchases", {
    method: "POST",
    body: JSON.stringify(payload),
  });
};

export const getPurchaseBatches = (filters?: {
  ingredientId?: string;
  includeDepleted?: boolean;
}): Promise<StockBatchSummary[]> => {
  const query = buildQueryString({
    ingredientId: filters?.ingredientId,
    includeDepleted: filters?.includeDepleted ? "true" : undefined,
  });
  return apiRequest<StockBatchSummary[]>(`/inventory/batches${query}`);
};

export const checkStockAvailability = (
  payload: CheckAvailabilityPayload,
): Promise<AvailabilityCheckResponse> => {
  return apiRequest<AvailabilityCheckResponse>("/inventory/check-availability", {
    method: "POST",
    body: JSON.stringify(payload),
  });
};

export const reserveStockForOrder = (
  payload: ReserveOrderStockPayload,
): Promise<ReserveOrderStockResponse> => {
  return apiRequest<ReserveOrderStockResponse>("/inventory/reservations", {
    method: "POST",
    body: JSON.stringify(payload),
  });
};

export const getOrderReservations = (
  orderId: string,
): Promise<OrderReservationsResponse> => {
  return apiRequest<OrderReservationsResponse>(
    `/inventory/orders/${encodeURIComponent(orderId)}/reservations`,
  );
};

export const deductActualUsageForOrder = (
  orderId: string,
  payload: Omit<DeductOrderUsagePayload, "orderId">,
): Promise<DeductOrderUsageResponse> => {
  return apiRequest<DeductOrderUsageResponse>(
    `/inventory/orders/${encodeURIComponent(orderId)}/deduct`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
};

export const adjustStockForCancelledOrder = (
  orderId: string,
  payload: Omit<CancelOrderStockPayload, "orderId">,
): Promise<CancelOrderStockResponse> => {
  return apiRequest<CancelOrderStockResponse>(
    `/inventory/orders/${encodeURIComponent(orderId)}/cancel`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
};

export const recordManualStockAdjustment = (
  payload: ManualStockAdjustmentPayload,
): Promise<ManualStockAdjustmentResponse> => {
  return apiRequest<ManualStockAdjustmentResponse>("/inventory/adjustments", {
    method: "POST",
    body: JSON.stringify(payload),
  });
};

export const getStockMovements = (
  filters?: StockMovementFilters,
): Promise<StockMovementItem[]> => {
  const query = buildQueryString({
    ingredientId: filters?.ingredientId,
    orderId: filters?.orderId,
    stockPurchaseId: filters?.stockPurchaseId,
    type: filters?.type,
    startDate: filters?.startDate,
    endDate: filters?.endDate,
    limit: filters?.limit,
  });
  return apiRequest<StockMovementItem[]>(`/inventory/movements${query}`);
};

export const getLowStockAlerts = (): Promise<LowStockAlertsResponse> => {
  return apiRequest<LowStockAlertsResponse>("/inventory/alerts/low-stock");
};

export const getProductRecipe = (
  productId: string,
): Promise<ProductRecipeResponse> => {
  return apiRequest<ProductRecipeResponse>(
    `/inventory/products/${encodeURIComponent(productId)}/recipe`,
  );
};

export const saveProductRecipe = (
  productId: string,
  payload: SaveProductRecipePayload,
): Promise<ProductRecipeResponse> => {
  return apiRequest<ProductRecipeResponse>(
    `/inventory/products/${encodeURIComponent(productId)}/recipe`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    },
  );
};

export const getOrdersForInventory = async (
  pageSize = 50,
): Promise<InventoryOrderOption[]> => {
  const response = await apiRequest<{
    items: Array<{
      id: string;
      orderNumber: string;
      orderType: "STANDARD" | "CUSTOM";
      status: string;
      customer?: { name?: string };
      totalAmount: string;
      deliveryDate: string | null;
      createdAt: string;
    }>;
  }>(`/orders?pageSize=${pageSize}`);

  return (response.items ?? []).map((order) => ({
    id: order.id,
    orderNumber: order.orderNumber,
    orderType: order.orderType,
    status: order.status,
    customerName: order.customer?.name ?? "Customer",
    totalAmount: order.totalAmount,
    deliveryDate: order.deliveryDate,
    createdAt: order.createdAt,
  }));
};

export const getOrdersInventoryTracking = (): Promise<OrderInventoryCard[]> => {
  return apiRequest<OrderInventoryCard[]>("/inventory/orders-tracking");
};

export const getOrderInventoryDetail = (
  orderId: string,
): Promise<OrderInventoryDetailResponse> => {
  return apiRequest<OrderInventoryDetailResponse>(
    `/inventory/orders/${encodeURIComponent(orderId)}/detail`,
  );
};
