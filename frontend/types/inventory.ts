export type StockAlertLevel = "OK" | "LOW_STOCK" | "OUT_OF_STOCK";

export type BatchStatus = "ACTIVE" | "FULLY_RESERVED" | "DEPLETED";

export type StockMovementType =
  | "PURCHASE"
  | "RESERVE"
  | "RELEASE_RESERVATION"
  | "DEDUCT_USAGE"
  | "ADJUSTMENT"
  | "WASTAGE";

export type BatchReservationStatus =
  | "RESERVED"
  | "DEDUCTED"
  | "RELEASED"
  | "WASTED";

export interface IngredientSummary {
  id: string;
  name: string;
  unit: string;
  currentStock: number;
  reservedStock: number;
  availableStock: number;
  reorderLevel: number;
  currentUnitPrice: number;
  isLowStock: boolean;
  alertLevel: StockAlertLevel;
  shortfall: number;
  preferredSupplier: string | null;
  alternativeSupplier: string | null;
  notes: string | null;
  activeBatchCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateIngredientPayload {
  name: string;
  unit: string;
  reorderLevel?: number;
  currentUnitPrice?: number;
  preferredSupplier?: string | null;
  alternativeSupplier?: string | null;
  notes?: string | null;
}

export interface UpdateIngredientPayload {
  name?: string;
  unit?: string;
  reorderLevel?: number;
  currentUnitPrice?: number;
  preferredSupplier?: string | null;
  alternativeSupplier?: string | null;
  notes?: string | null;
}

export interface StockBatchSummary {
  id: string;
  ingredientId: string;
  ingredientName: string | null;
  unit: string | null;
  quantity: number;
  quantityRemaining: number;
  quantityReserved: number;
  quantityAvailable: number;
  unitPrice: number;
  totalCost: number;
  supplierName: string | null;
  purchaseDate: string;
  notes: string | null;
  recordedById: string | null;
  status: BatchStatus;
  createdAt: string;
}

export interface CreateStockPurchasePayload {
  ingredientId: string;
  quantity: number;
  unitPrice: number;
  purchaseDate?: string;
  supplierName?: string | null;
  notes?: string | null;
}

export interface RecordStockPurchaseResponse {
  batch: StockBatchSummary;
  ingredient: IngredientSummary;
}

export interface IngredientBatchesResponse {
  ingredient: IngredientSummary;
  batches: StockBatchSummary[];
}

export interface StockMovementItem {
  id: string;
  ingredientId: string;
  ingredient: {
    id: string;
    name: string;
    unit: string;
  };
  stockPurchaseId: string | null;
  stockPurchase: {
    id: string;
    purchaseDate: string;
    unitPrice: number;
    supplierName: string | null;
  } | null;
  orderId: string | null;
  order: {
    id: string;
    orderNumber: string;
    status: string;
  } | null;
  type: StockMovementType;
  quantity: number;
  unitPriceAtTime: number | null;
  notes: string | null;
  createdAt: string;
}

export interface IngredientDetails extends IngredientSummary {
  batches: StockBatchSummary[];
  recentMovements: StockMovementItem[];
}

export interface LowStockAlertItem {
  ingredientId: string;
  ingredientName: string;
  unit: string;
  currentStock: number;
  reservedStock: number;
  availableStock: number;
  reorderLevel: number;
  shortfall: number;
  alertLevel: "LOW_STOCK" | "OUT_OF_STOCK";
  currentUnitPrice: number;
  preferredSupplier: string | null;
  alternativeSupplier: string | null;
}

export interface LowStockAlertsResponse {
  summary: {
    totalAlerts: number;
    outOfStockCount: number;
    lowStockCount: number;
  };
  alerts: LowStockAlertItem[];
}

export interface IngredientRequirementPayload {
  ingredientId: string;
  quantity: number;
}

export interface CheckAvailabilityPayload {
  items?: IngredientRequirementPayload[];
  productId?: string;
  productQuantity?: number;
}

export interface FifoBatchAllocationPreview {
  stockPurchaseId: string;
  purchaseDate: string;
  unitPrice: number;
  quantityAllocated: number;
  lineCost: number;
}

export interface IngredientAvailabilityResult {
  ingredientId: string;
  ingredientName: string;
  unit: string;
  requiredQuantity: number;
  currentStock: number;
  reservedStock: number;
  availableStock: number;
  isSufficient: boolean;
  shortfall: number;
  estimatedFifoCost: number;
  allocations: FifoBatchAllocationPreview[];
}

export interface AvailabilityCheckResponse {
  isAllSufficient: boolean;
  totalEstimatedFifoCost: number;
  shortages: IngredientAvailabilityResult[];
  items: IngredientAvailabilityResult[];
}

export interface ReserveOrderStockPayload {
  orderId: string;
  items?: IngredientRequirementPayload[];
  notes?: string | null;
}

export interface ReserveOrderStockResponse {
  orderId: string;
  orderNumber: string;
  totalEstimatedFifoCost: number;
  reservedItems: Array<{
    ingredientId: string;
    ingredientName: string;
    unit: string;
    reservedQuantity: number;
    averageUnitCost: number;
    estimatedFifoCost: number;
    allocations: FifoBatchAllocationPreview[];
  }>;
  affectedIngredients: IngredientSummary[];
}

export interface OrderReservationsResponse {
  orderId: string;
  orderNumber: string;
  orderStatus: string;
  usages: Array<{
    id: string;
    ingredientId: string;
    ingredientName: string;
    unit: string;
    reservedQuantity: number;
    actualQuantity: number | null;
    unitCost: number;
    isDeducted: boolean;
    batchReservations: Array<{
      id: string;
      stockPurchaseId: string;
      purchaseDate: string;
      supplierName: string | null;
      quantityReserved: number;
      quantityUsed: number | null;
      unitCost: number;
      status: BatchReservationStatus;
    }>;
  }>;
}

export interface ActualUsageItemPayload {
  ingredientId: string;
  actualQuantity: number;
  notes?: string | null;
}

export interface DeductOrderUsagePayload {
  orderId: string;
  items?: ActualUsageItemPayload[];
  notes?: string | null;
}

export interface DeductOrderUsageResponse {
  orderId: string;
  orderNumber: string;
  totalActualIngredientCost: number;
  deductedItems: Array<{
    ingredientId: string;
    ingredientName: string;
    unit: string;
    reservedQuantity: number;
    actualQuantity: number;
    variance: number;
    actualCost: number;
    batchDeductions: Array<{
      stockPurchaseId: string;
      quantityDeducted: number;
      quantityReleased: number;
      unitCost: number;
      lineCost: number;
    }>;
  }>;
  lowStockAlertsTriggered: IngredientSummary[];
}

export interface CancelOrderWasteItemPayload {
  ingredientId: string;
  wastedQuantity: number;
  notes?: string | null;
}

export interface CancelOrderStockPayload {
  orderId: string;
  mode: "RELEASE_ALL" | "PARTIAL_WASTE";
  wastedItems?: CancelOrderWasteItemPayload[];
  notes?: string | null;
}

export interface CancelOrderStockResponse {
  orderId: string;
  orderNumber: string;
  mode: "RELEASE_ALL" | "PARTIAL_WASTE";
  alreadyReleased: boolean;
  totalWastedCost: number;
  adjustments: Array<{
    ingredientId: string;
    ingredientName: string;
    unit: string;
    reservedQuantity: number;
    wastedQuantity: number;
    releasedQuantity: number;
    wastedCost: number;
  }>;
  affectedIngredients: IngredientSummary[];
}

export interface ManualStockAdjustmentPayload {
  ingredientId: string;
  type: "ADJUSTMENT" | "WASTAGE";
  direction: "INCREASE" | "DECREASE";
  quantity: number;
  stockPurchaseId?: string | null;
  unitPrice?: number | null;
  supplierName?: string | null;
  notes: string;
}

export interface ManualStockAdjustmentResponse {
  ingredient: IngredientSummary;
  type: "ADJUSTMENT" | "WASTAGE";
  direction: "INCREASE" | "DECREASE";
  quantity: number;
  affectedBatches: Array<{
    stockPurchaseId: string;
    quantityChanged: number;
    unitPrice: number;
  }>;
}

export interface StockMovementFilters {
  ingredientId?: string;
  orderId?: string;
  stockPurchaseId?: string;
  type?: StockMovementType;
  startDate?: string;
  endDate?: string;
  limit?: number;
}

export interface ProductRecipeItemSummary {
  id: string;
  ingredientId: string;
  ingredientName: string;
  unit: string;
  quantity: number;
  notes: string | null;
  availableStock: number;
  currentUnitPrice: number;
  estimatedLineCost: number;
}

export interface ProductRecipeResponse {
  product: {
    id: string;
    name: string;
    category: string;
    unit: string;
    isAvailable: boolean;
    estimatedCost: number;
  };
  items: ProductRecipeItemSummary[];
  estimatedUnitIngredientCost: number;
}

export interface SaveProductRecipePayload {
  items: Array<{
    ingredientId: string;
    quantity: number;
    notes?: string | null;
  }>;
}

export interface InventoryOrderOption {
  id: string;
  orderNumber: string;
  orderType: "STANDARD" | "CUSTOM";
  status: string;
  customerName: string;
  totalAmount: string;
  deliveryDate: string | null;
  createdAt: string;
}

export interface OrderInventoryCardIngredient {
  ingredientId: string;
  ingredientName: string;
  unit: string;
  requiredQuantity: number;
  deductedQuantity: number;
  reservedQuantity: number;
  isDeducted: boolean;
  unitCost: number;
  lineCost: number;
  batchCount: number;
}

export interface OrderInventoryCard {
  orderId: string;
  orderNumber: string;
  orderType: "STANDARD" | "CUSTOM" | string;
  status: string;
  customerName: string;
  customerPhone: string | null;
  deliveryDate: string | null;
  confirmedAt: string | null;
  createdAt: string;
  totalAmount: number;
  estimatedCost: number;
  actualCost: number | null;
  items: Array<{
    id: string;
    productId: string | null;
    itemName: string;
    quantity: number;
    unitPrice: number;
    subtotal: number;
  }>;
  inventoryStatus: "DEDUCTED" | "RESERVED" | "NOT_TRACKED";
  ingredients: OrderInventoryCardIngredient[];
  totalIngredientCost: number;
}

export interface OrderInventoryDetailResponse {
  order: {
    id: string;
    orderNumber: string;
    orderType: string;
    status: string;
    customer: {
      name: string;
      email: string | null;
      phone: string | null;
    };
    deliveryMethod: string;
    deliveryDate: string | null;
    deliveryAddress: string | null;
    totalAmount: number;
    estimatedCost: number;
    actualCost: number | null;
    estimatedProfit: number;
    actualProfit: number | null;
    confirmedAt: string | null;
    createdAt: string;
  };
  items: Array<{
    id: string;
    productId: string | null;
    itemName: string;
    quantity: number;
    unitPrice: number;
    subtotal: number;
  }>;
  requiredIngredients: Array<{
    ingredientId: string;
    ingredientName: string;
    unit: string;
    requiredQuantity: number;
    availableStock: number;
    currentUnitPrice: number;
  }>;
  usages: Array<{
    id: string;
    ingredientId: string;
    ingredientName: string;
    unit: string;
    reservedQuantity: number;
    actualQuantity: number | null;
    isDeducted: boolean;
    unitCost: number;
    lineCost: number;
    batchReservations: Array<{
      id: string;
      stockPurchaseId: string;
      purchaseDate: string;
      supplierName: string | null;
      quantityReserved: number;
      quantityUsed: number | null;
      unitCost: number;
      lineCost: number;
      status: string;
    }>;
  }>;
  movements: Array<{
    id: string;
    type: StockMovementType;
    ingredientId: string;
    ingredientName: string;
    unit: string;
    quantity: number;
    unitPriceAtTime: number | null;
    stockPurchaseId: string | null;
    purchaseDate: string | null;
    notes: string | null;
    createdAt: string;
  }>;
}
