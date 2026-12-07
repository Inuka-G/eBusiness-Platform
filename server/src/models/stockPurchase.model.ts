import type {
  BatchReservationStatus,
  Prisma,
  StockMovementType,
  StockPurchase,
} from "@prisma/client";
import prisma from "../config/database.js";
import {
  type DbClient,
  InventoryError,
  assertPlainObject,
  parseNonEmptyString,
  parseNonNegativeNumber,
  parseOptionalDate,
  parseOptionalText,
  parsePositiveNumber,
  roundMoney,
  roundQty,
  roundUnitPrice,
  toNumber,
} from "./ingredient.model.js";

export type BatchStatus = "ACTIVE" | "FULLY_RESERVED" | "DEPLETED";

export interface CreateStockPurchaseInput {
  ingredientId: string;
  quantity: number;
  unitPrice: number;
  purchaseDate?: Date;
  supplierName?: string | null;
  notes?: string | null;
  recordedById?: string | null;
}

export interface BatchFilters {
  ingredientId?: string;
  includeDepleted?: boolean;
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
  purchaseDate: Date;
  notes: string | null;
  recordedById: string | null;
  status: BatchStatus;
  createdAt: Date;
}

export interface IngredientRequirementInput {
  ingredientId: string;
  quantity: number;
}

export interface CheckAvailabilityInput {
  items?: IngredientRequirementInput[];
  productId?: string;
  productQuantity?: number;
}

export interface FifoBatchAllocationPreview {
  stockPurchaseId: string;
  purchaseDate: Date;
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

export interface ReserveOrderStockInput {
  orderId: string;
  items?: IngredientRequirementInput[];
  notes?: string | null;
}

export interface ActualUsageItemInput {
  ingredientId: string;
  actualQuantity: number;
  notes?: string | null;
}

export interface DeductOrderUsageInput {
  orderId: string;
  items?: ActualUsageItemInput[];
  notes?: string | null;
}

export interface CancelOrderWasteItemInput {
  ingredientId: string;
  wastedQuantity: number;
  notes?: string | null;
}

export interface CancelOrderStockInput {
  orderId: string;
  mode: "RELEASE_ALL" | "PARTIAL_WASTE";
  wastedItems?: CancelOrderWasteItemInput[];
  notes?: string | null;
}

export interface ManualStockAdjustmentInput {
  ingredientId: string;
  type: "ADJUSTMENT" | "WASTAGE";
  direction: "INCREASE" | "DECREASE";
  quantity: number;
  stockPurchaseId?: string | null;
  unitPrice?: number | null;
  supplierName?: string | null;
  notes: string;
  recordedById?: string | null;
}

export interface MovementFilters {
  ingredientId?: string;
  orderId?: string;
  stockPurchaseId?: string;
  type?: StockMovementType;
  startDate?: Date;
  endDate?: Date;
  limit?: number;
}

export type StockPurchaseWithIngredient = StockPurchase & {
  ingredient?: {
    name: string;
    unit: string;
  };
};

const VALID_STOCK_MOVEMENT_TYPES: readonly StockMovementType[] = [
  "PURCHASE",
  "RESERVE",
  "RELEASE_RESERVATION",
  "DEDUCT_USAGE",
  "ADJUSTMENT",
  "WASTAGE",
];

const parseRequirementItems = (
  rawItems: unknown,
  fieldName = "items",
): IngredientRequirementInput[] => {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new InventoryError(400, `${fieldName} must be a non-empty array`);
  }

  const merged = new Map<string, number>();

  rawItems.forEach((rawItem, index) => {
    const item = assertPlainObject(rawItem, `${fieldName}[${index}]`);
    const ingredientId = parseNonEmptyString(
      item.ingredientId,
      `${fieldName}[${index}].ingredientId`,
    );
    const quantity = roundQty(
      parsePositiveNumber(item.quantity, `${fieldName}[${index}].quantity`),
    );
    merged.set(ingredientId, roundQty((merged.get(ingredientId) ?? 0) + quantity));
  });

  return Array.from(merged.entries()).map(([ingredientId, quantity]) => ({
    ingredientId,
    quantity,
  }));
};

export const validateCreateStockPurchaseInput = (
  raw: unknown,
): CreateStockPurchaseInput => {
  const body = assertPlainObject(raw);

  const ingredientId = parseNonEmptyString(body.ingredientId, "ingredientId");
  const quantity = roundQty(parsePositiveNumber(body.quantity, "quantity"));
  const unitPrice = roundUnitPrice(
    parseNonNegativeNumber(body.unitPrice, "unitPrice"),
  );
  const purchaseDate = parseOptionalDate(body.purchaseDate, "purchaseDate");
  const supplierName = parseOptionalText(body.supplierName, "supplierName");
  const notes = parseOptionalText(body.notes, "notes");
  const recordedById = parseOptionalText(body.recordedById, "recordedById");

  return {
    ingredientId,
    quantity,
    unitPrice,
    ...(purchaseDate !== undefined ? { purchaseDate } : {}),
    ...(supplierName !== undefined ? { supplierName } : {}),
    ...(notes !== undefined ? { notes } : {}),
    ...(recordedById !== undefined ? { recordedById } : {}),
  };
};

export const validateCheckAvailabilityInput = (
  raw: unknown,
): CheckAvailabilityInput => {
  const body = assertPlainObject(raw);
  const hasItems = body.items !== undefined;
  const hasProductId = body.productId !== undefined;

  if (!hasItems && !hasProductId) {
    throw new InventoryError(
      400,
      "Provide either items or productId to check availability",
    );
  }

  const result: CheckAvailabilityInput = {};

  if (hasItems) {
    result.items = parseRequirementItems(body.items, "items");
  }

  if (hasProductId) {
    result.productId = parseNonEmptyString(body.productId, "productId");
    if (body.productQuantity !== undefined) {
      const qty = parsePositiveNumber(body.productQuantity, "productQuantity");
      if (!Number.isInteger(qty)) {
        throw new InventoryError(400, "productQuantity must be a positive integer");
      }
      result.productQuantity = qty;
    } else {
      result.productQuantity = 1;
    }
  }

  return result;
};

export const validateReserveOrderStockInput = (
  raw: unknown,
): ReserveOrderStockInput => {
  const body = assertPlainObject(raw);
  const orderId = parseNonEmptyString(body.orderId, "orderId");
  const result: ReserveOrderStockInput = { orderId };

  if (body.items !== undefined) {
    result.items = parseRequirementItems(body.items, "items");
  }
  if (body.notes !== undefined) {
    result.notes = parseOptionalText(body.notes, "notes");
  }

  return result;
};

export const validateDeductOrderUsageInput = (
  raw: unknown,
): DeductOrderUsageInput => {
  const body = assertPlainObject(raw);
  const orderId = parseNonEmptyString(body.orderId, "orderId");
  const result: DeductOrderUsageInput = { orderId };

  if (body.items !== undefined) {
    if (!Array.isArray(body.items) || body.items.length === 0) {
      throw new InventoryError(400, "items must be a non-empty array when provided");
    }

    const seen = new Set<string>();
    result.items = body.items.map((rawItem, index) => {
      const item = assertPlainObject(rawItem, `items[${index}]`);
      const ingredientId = parseNonEmptyString(
        item.ingredientId,
        `items[${index}].ingredientId`,
      );
      if (seen.has(ingredientId)) {
        throw new InventoryError(
          400,
          `Duplicate ingredientId '${ingredientId}' in deduction items`,
        );
      }
      seen.add(ingredientId);

      const actualQuantity = roundQty(
        parseNonNegativeNumber(
          item.actualQuantity,
          `items[${index}].actualQuantity`,
        ),
      );
      const notes =
        item.notes !== undefined
          ? parseOptionalText(item.notes, `items[${index}].notes`)
          : undefined;

      return {
        ingredientId,
        actualQuantity,
        ...(notes !== undefined ? { notes } : {}),
      };
    });
  }

  if (body.notes !== undefined) {
    result.notes = parseOptionalText(body.notes, "notes");
  }

  return result;
};

export const validateCancelOrderStockInput = (
  raw: unknown,
): CancelOrderStockInput => {
  const body = assertPlainObject(raw);
  const orderId = parseNonEmptyString(body.orderId, "orderId");

  const rawMode = body.mode === undefined ? "RELEASE_ALL" : body.mode;
  if (rawMode !== "RELEASE_ALL" && rawMode !== "PARTIAL_WASTE") {
    throw new InventoryError(
      400,
      "mode must be either 'RELEASE_ALL' or 'PARTIAL_WASTE'",
    );
  }

  const result: CancelOrderStockInput = {
    orderId,
    mode: rawMode,
  };

  if (rawMode === "PARTIAL_WASTE") {
    if (!Array.isArray(body.wastedItems) || body.wastedItems.length === 0) {
      throw new InventoryError(
        400,
        "wastedItems must be a non-empty array when mode is 'PARTIAL_WASTE'",
      );
    }

    const seen = new Set<string>();
    result.wastedItems = body.wastedItems.map((rawItem, index) => {
      const item = assertPlainObject(rawItem, `wastedItems[${index}]`);
      const ingredientId = parseNonEmptyString(
        item.ingredientId,
        `wastedItems[${index}].ingredientId`,
      );
      if (seen.has(ingredientId)) {
        throw new InventoryError(
          400,
          `Duplicate ingredientId '${ingredientId}' in wastedItems`,
        );
      }
      seen.add(ingredientId);

      const wastedQuantity = roundQty(
        parseNonNegativeNumber(
          item.wastedQuantity,
          `wastedItems[${index}].wastedQuantity`,
        ),
      );
      const notes =
        item.notes !== undefined
          ? parseOptionalText(item.notes, `wastedItems[${index}].notes`)
          : undefined;

      return {
        ingredientId,
        wastedQuantity,
        ...(notes !== undefined ? { notes } : {}),
      };
    });
  }

  if (body.notes !== undefined) {
    result.notes = parseOptionalText(body.notes, "notes");
  }

  return result;
};

export const validateManualStockAdjustmentInput = (
  raw: unknown,
): ManualStockAdjustmentInput => {
  const body = assertPlainObject(raw);
  const ingredientId = parseNonEmptyString(body.ingredientId, "ingredientId");

  if (body.type !== "ADJUSTMENT" && body.type !== "WASTAGE") {
    throw new InventoryError(
      400,
      "type must be either 'ADJUSTMENT' or 'WASTAGE'",
    );
  }

  let direction: "INCREASE" | "DECREASE";
  if (body.type === "WASTAGE") {
    if (body.direction !== undefined && body.direction !== "DECREASE") {
      throw new InventoryError(400, "WASTAGE direction must be 'DECREASE'");
    }
    direction = "DECREASE";
  } else {
    if (body.direction !== "INCREASE" && body.direction !== "DECREASE") {
      throw new InventoryError(
        400,
        "ADJUSTMENT direction must be either 'INCREASE' or 'DECREASE'",
      );
    }
    direction = body.direction;
  }

  const quantity = roundQty(parsePositiveNumber(body.quantity, "quantity"));
  const notes = parseNonEmptyString(body.notes, "notes");

  const result: ManualStockAdjustmentInput = {
    ingredientId,
    type: body.type,
    direction,
    quantity,
    notes,
  };

  if (body.stockPurchaseId !== undefined) {
    result.stockPurchaseId = parseOptionalText(
      body.stockPurchaseId,
      "stockPurchaseId",
    );
  }

  if (body.unitPrice !== undefined) {
    if (body.unitPrice === null) {
      result.unitPrice = null;
    } else {
      result.unitPrice = roundUnitPrice(
        parseNonNegativeNumber(body.unitPrice, "unitPrice"),
      );
    }
  }

  if (body.supplierName !== undefined) {
    result.supplierName = parseOptionalText(body.supplierName, "supplierName");
  }

  if (body.recordedById !== undefined) {
    result.recordedById = parseOptionalText(body.recordedById, "recordedById");
  }

  return result;
};

export const validateMovementFilters = (
  raw: Record<string, unknown>,
): MovementFilters => {
  const filters: MovementFilters = {};

  if (typeof raw.ingredientId === "string" && raw.ingredientId.trim()) {
    filters.ingredientId = raw.ingredientId.trim();
  }
  if (typeof raw.orderId === "string" && raw.orderId.trim()) {
    filters.orderId = raw.orderId.trim();
  }
  if (typeof raw.stockPurchaseId === "string" && raw.stockPurchaseId.trim()) {
    filters.stockPurchaseId = raw.stockPurchaseId.trim();
  }

  if (raw.type !== undefined && raw.type !== "") {
    if (
      typeof raw.type !== "string" ||
      !VALID_STOCK_MOVEMENT_TYPES.includes(raw.type as StockMovementType)
    ) {
      throw new InventoryError(
        400,
        `type must be one of: ${VALID_STOCK_MOVEMENT_TYPES.join(", ")}`,
      );
    }
    filters.type = raw.type as StockMovementType;
  }

  if (raw.startDate !== undefined && raw.startDate !== "") {
    filters.startDate = parseOptionalDate(raw.startDate, "startDate");
  }
  if (raw.endDate !== undefined && raw.endDate !== "") {
    filters.endDate = parseOptionalDate(raw.endDate, "endDate");
  }
  if (filters.startDate && filters.endDate && filters.startDate > filters.endDate) {
    throw new InventoryError(400, "startDate cannot be after endDate");
  }

  if (raw.limit !== undefined && raw.limit !== "") {
    const parsedLimit = parsePositiveNumber(raw.limit, "limit");
    if (!Number.isInteger(parsedLimit)) {
      throw new InventoryError(400, "limit must be a positive integer");
    }
    filters.limit = Math.min(200, Math.max(1, parsedLimit));
  } else {
    filters.limit = 50;
  }

  return filters;
};

export const formatStockBatchSummary = (
  batch: StockPurchaseWithIngredient,
): StockBatchSummary => {
  const quantity = roundQty(toNumber(batch.quantity));
  const quantityRemaining = roundQty(toNumber(batch.quantityRemaining));
  const quantityReserved = roundQty(toNumber(batch.quantityReserved));
  const quantityAvailable = roundQty(
    Math.max(0, quantityRemaining - quantityReserved),
  );
  const unitPrice = roundUnitPrice(toNumber(batch.unitPrice));
  const totalCost = roundMoney(toNumber(batch.totalCost));

  const status: BatchStatus =
    quantityRemaining <= 0
      ? "DEPLETED"
      : quantityAvailable <= 0
        ? "FULLY_RESERVED"
        : "ACTIVE";

  return {
    id: batch.id,
    ingredientId: batch.ingredientId,
    ingredientName: batch.ingredient?.name ?? null,
    unit: batch.ingredient?.unit ?? null,
    quantity,
    quantityRemaining,
    quantityReserved,
    quantityAvailable,
    unitPrice,
    totalCost,
    supplierName: batch.supplierName,
    purchaseDate: batch.purchaseDate,
    notes: batch.notes,
    recordedById: batch.recordedById,
    status,
    createdAt: batch.createdAt,
  };
};

export const createStockPurchaseBatch = (
  data: CreateStockPurchaseInput,
  db: DbClient = prisma,
): Promise<StockPurchaseWithIngredient> => {
  const quantity = roundQty(data.quantity);
  const unitPrice = roundUnitPrice(data.unitPrice);
  const totalCost = roundMoney(quantity * unitPrice);

  return db.stockPurchase.create({
    data: {
      ingredientId: data.ingredientId,
      quantity,
      quantityRemaining: quantity,
      quantityReserved: 0,
      unitPrice,
      totalCost,
      supplierName: data.supplierName ?? null,
      purchaseDate: data.purchaseDate ?? new Date(),
      notes: data.notes ?? null,
      recordedById: data.recordedById ?? null,
    },
    include: {
      ingredient: {
        select: {
          name: true,
          unit: true,
        },
      },
    },
  });
};

export const findStockPurchaseById = (
  id: string,
  db: DbClient = prisma,
): Promise<StockPurchaseWithIngredient | null> => {
  return db.stockPurchase.findUnique({
    where: { id },
    include: {
      ingredient: {
        select: {
          name: true,
          unit: true,
        },
      },
    },
  });
};

export const findFifoBatchesForIngredient = (
  ingredientId: string,
  onlyWithRemaining = true,
  db: DbClient = prisma,
): Promise<StockPurchaseWithIngredient[]> => {
  return db.stockPurchase.findMany({
    where: {
      ingredientId,
      ...(onlyWithRemaining ? { quantityRemaining: { gt: 0 } } : {}),
    },
    include: {
      ingredient: {
        select: {
          name: true,
          unit: true,
        },
      },
    },
    orderBy: [{ purchaseDate: "asc" }, { createdAt: "asc" }, { id: "asc" }],
  });
};

export const findStockBatches = (
  filters: BatchFilters = {},
  db: DbClient = prisma,
): Promise<StockPurchaseWithIngredient[]> => {
  return db.stockPurchase.findMany({
    where: {
      ...(filters.ingredientId ? { ingredientId: filters.ingredientId } : {}),
      ...(!filters.includeDepleted ? { quantityRemaining: { gt: 0 } } : {}),
    },
    include: {
      ingredient: {
        select: {
          name: true,
          unit: true,
        },
      },
    },
    orderBy: [{ purchaseDate: "asc" }, { createdAt: "asc" }, { id: "asc" }],
  });
};

export const updateStockPurchaseBatch = (
  id: string,
  data: Prisma.StockPurchaseUpdateInput,
  db: DbClient = prisma,
): Promise<StockPurchaseWithIngredient> => {
  return db.stockPurchase.update({
    where: { id },
    data,
    include: {
      ingredient: {
        select: {
          name: true,
          unit: true,
        },
      },
    },
  });
};

export const createStockMovementRecord = (
  data: {
    ingredientId: string;
    stockPurchaseId?: string | null;
    orderId?: string | null;
    type: StockMovementType;
    quantity: number;
    unitPriceAtTime?: number | null;
    notes?: string | null;
  },
  db: DbClient = prisma,
) => {
  return db.stockMovement.create({
    data: {
      ingredientId: data.ingredientId,
      stockPurchaseId: data.stockPurchaseId ?? null,
      orderId: data.orderId ?? null,
      type: data.type,
      quantity: roundQty(data.quantity),
      unitPriceAtTime:
        data.unitPriceAtTime !== undefined && data.unitPriceAtTime !== null
          ? roundUnitPrice(data.unitPriceAtTime)
          : null,
      notes: data.notes ?? null,
    },
  });
};

export const findStockMovements = (
  filters: MovementFilters,
  db: DbClient = prisma,
) => {
  return db.stockMovement.findMany({
    where: {
      ...(filters.ingredientId ? { ingredientId: filters.ingredientId } : {}),
      ...(filters.orderId ? { orderId: filters.orderId } : {}),
      ...(filters.stockPurchaseId
        ? { stockPurchaseId: filters.stockPurchaseId }
        : {}),
      ...(filters.type ? { type: filters.type } : {}),
      ...(filters.startDate || filters.endDate
        ? {
            createdAt: {
              ...(filters.startDate ? { gte: filters.startDate } : {}),
              ...(filters.endDate ? { lte: filters.endDate } : {}),
            },
          }
        : {}),
    },
    include: {
      ingredient: {
        select: {
          id: true,
          name: true,
          unit: true,
        },
      },
      stockPurchase: {
        select: {
          id: true,
          purchaseDate: true,
          unitPrice: true,
          supplierName: true,
        },
      },
      order: {
        select: {
          id: true,
          orderNumber: true,
          status: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: filters.limit ?? 50,
  });
};

export const findOrderBatchReservations = (
  orderId: string,
  status?: BatchReservationStatus,
  db: DbClient = prisma,
) => {
  return db.stockBatchReservation.findMany({
    where: {
      orderId,
      ...(status ? { status } : {}),
    },
    include: {
      stockPurchase: true,
      orderIngredientUsage: true,
    },
    orderBy: [{ stockPurchase: { purchaseDate: "asc" } }, { createdAt: "asc" }],
  });
};
