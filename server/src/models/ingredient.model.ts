import type { Ingredient, Prisma, PrismaClient } from "@prisma/client";
import prisma from "../config/database.js";

export type DbClient = PrismaClient | Prisma.TransactionClient;

/**
 * Domain error thrown by inventory validation and service operations.
 * Controllers map `statusCode` directly to HTTP responses.
 */
export class InventoryError extends Error {
  readonly statusCode: number;
  readonly details?: unknown;

  constructor(statusCode: number, message: string, details?: unknown) {
    super(message);
    this.name = "InventoryError";
    this.statusCode = statusCode;
    this.details = details;
  }
}

export const QUANTITY_EPSILON = 0.0005;

const roundTo = (value: number, decimals: number): number => {
  const factor = 10 ** decimals;
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
};

export const toNumber = (
  value: Prisma.Decimal | number | string | null | undefined,
): number => {
  if (value === null || value === undefined) return 0;
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? num : 0;
};

export const roundQty = (value: number): number => roundTo(value, 3);
export const roundUnitPrice = (value: number): number => roundTo(value, 4);
export const roundMoney = (value: number): number => roundTo(value, 2);

export type StockAlertLevel = "OK" | "LOW_STOCK" | "OUT_OF_STOCK";

export interface CreateIngredientInput {
  name: string;
  unit: string;
  reorderLevel?: number;
  currentUnitPrice?: number;
  preferredSupplier?: string | null;
  alternativeSupplier?: string | null;
  notes?: string | null;
}

export interface UpdateIngredientInput {
  name?: string;
  unit?: string;
  reorderLevel?: number;
  currentUnitPrice?: number;
  preferredSupplier?: string | null;
  alternativeSupplier?: string | null;
  notes?: string | null;
}

export interface IngredientFilters {
  search?: string;
  lowStockOnly?: boolean;
}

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
  createdAt: Date;
  updatedAt: Date;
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

export type IngredientWithBatchCount = Ingredient & {
  _count?: {
    stockPurchases: number;
  };
};

const ACTIVE_BATCH_COUNT_INCLUDE = {
  _count: {
    select: {
      stockPurchases: {
        where: {
          quantityRemaining: {
            gt: 0,
          },
        },
      },
    },
  },
} as const;

export const assertPlainObject = (
  raw: unknown,
  label = "Request body",
): Record<string, unknown> => {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new InventoryError(400, `${label} must be a JSON object`);
  }
  return raw as Record<string, unknown>;
};

export const parseNonEmptyString = (
  value: unknown,
  fieldName: string,
): string => {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new InventoryError(400, `${fieldName} must be a non-empty string`);
  }
  return value.trim();
};

export const parseOptionalText = (
  value: unknown,
  fieldName = "Field",
): string | null | undefined => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") {
    throw new InventoryError(400, `${fieldName} must be a string or null`);
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const parseNumericValue = (value: unknown, fieldName: string): number => {
  if (typeof value === "boolean" || value === null || value === undefined) {
    throw new InventoryError(400, `${fieldName} must be a valid number`);
  }
  if (typeof value === "string" && value.trim().length === 0) {
    throw new InventoryError(400, `${fieldName} must be a valid number`);
  }
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) {
    throw new InventoryError(400, `${fieldName} must be a valid finite number`);
  }
  return num;
};

export const parsePositiveNumber = (
  value: unknown,
  fieldName: string,
): number => {
  const num = parseNumericValue(value, fieldName);
  if (num <= 0) {
    throw new InventoryError(400, `${fieldName} must be greater than 0`);
  }
  return num;
};

export const parseNonNegativeNumber = (
  value: unknown,
  fieldName: string,
): number => {
  const num = parseNumericValue(value, fieldName);
  if (num < 0) {
    throw new InventoryError(400, `${fieldName} must be 0 or greater`);
  }
  return num;
};

export const parseOptionalDate = (
  value: unknown,
  fieldName: string,
): Date | undefined => {
  if (value === undefined || value === null || value === "") return undefined;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new InventoryError(400, `${fieldName} must be a valid date`);
    }
    return value;
  }
  if (typeof value !== "string" && typeof value !== "number") {
    throw new InventoryError(400, `${fieldName} must be a valid date`);
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new InventoryError(400, `${fieldName} must be a valid date`);
  }
  return parsed;
};

export const validateCreateIngredientInput = (
  raw: unknown,
): CreateIngredientInput => {
  const body = assertPlainObject(raw);

  const name = parseNonEmptyString(body.name, "name");
  const unit = parseNonEmptyString(body.unit, "unit");

  const result: CreateIngredientInput = { name, unit };

  if (body.reorderLevel !== undefined) {
    result.reorderLevel = roundQty(
      parseNonNegativeNumber(body.reorderLevel, "reorderLevel"),
    );
  }
  if (body.currentUnitPrice !== undefined) {
    result.currentUnitPrice = roundUnitPrice(
      parseNonNegativeNumber(body.currentUnitPrice, "currentUnitPrice"),
    );
  }
  if (body.preferredSupplier !== undefined) {
    result.preferredSupplier = parseOptionalText(
      body.preferredSupplier,
      "preferredSupplier",
    );
  }
  if (body.alternativeSupplier !== undefined) {
    result.alternativeSupplier = parseOptionalText(
      body.alternativeSupplier,
      "alternativeSupplier",
    );
  }
  if (body.notes !== undefined) {
    result.notes = parseOptionalText(body.notes, "notes");
  }

  return result;
};

export const validateUpdateIngredientInput = (
  raw: unknown,
): UpdateIngredientInput => {
  const body = assertPlainObject(raw);
  const result: UpdateIngredientInput = {};

  if (body.name !== undefined) {
    result.name = parseNonEmptyString(body.name, "name");
  }
  if (body.unit !== undefined) {
    result.unit = parseNonEmptyString(body.unit, "unit");
  }
  if (body.reorderLevel !== undefined) {
    result.reorderLevel = roundQty(
      parseNonNegativeNumber(body.reorderLevel, "reorderLevel"),
    );
  }
  if (body.currentUnitPrice !== undefined) {
    result.currentUnitPrice = roundUnitPrice(
      parseNonNegativeNumber(body.currentUnitPrice, "currentUnitPrice"),
    );
  }
  if (body.preferredSupplier !== undefined) {
    result.preferredSupplier = parseOptionalText(
      body.preferredSupplier,
      "preferredSupplier",
    );
  }
  if (body.alternativeSupplier !== undefined) {
    result.alternativeSupplier = parseOptionalText(
      body.alternativeSupplier,
      "alternativeSupplier",
    );
  }
  if (body.notes !== undefined) {
    result.notes = parseOptionalText(body.notes, "notes");
  }

  if (Object.keys(result).length === 0) {
    throw new InventoryError(
      400,
      "At least one updatable ingredient field must be provided",
    );
  }

  return result;
};

export const formatIngredientSummary = (
  ingredient: IngredientWithBatchCount,
): IngredientSummary => {
  const currentStock = roundQty(toNumber(ingredient.currentStock));
  const reservedStock = roundQty(toNumber(ingredient.reservedStock));
  const availableStock = roundQty(Math.max(0, currentStock - reservedStock));
  const reorderLevel = roundQty(toNumber(ingredient.reorderLevel));
  const currentUnitPrice = roundUnitPrice(toNumber(ingredient.currentUnitPrice));

  const alertLevel: StockAlertLevel =
    availableStock <= 0
      ? "OUT_OF_STOCK"
      : availableStock <= reorderLevel
        ? "LOW_STOCK"
        : "OK";

  const isLowStock = availableStock <= reorderLevel;
  const shortfall = roundQty(Math.max(0, reorderLevel - availableStock));

  return {
    id: ingredient.id,
    name: ingredient.name,
    unit: ingredient.unit,
    currentStock,
    reservedStock,
    availableStock,
    reorderLevel,
    currentUnitPrice,
    isLowStock,
    alertLevel,
    shortfall,
    preferredSupplier: ingredient.preferredSupplier,
    alternativeSupplier: ingredient.alternativeSupplier,
    notes: ingredient.notes,
    activeBatchCount: ingredient._count?.stockPurchases ?? 0,
    createdAt: ingredient.createdAt,
    updatedAt: ingredient.updatedAt,
  };
};

export const findAllIngredients = (
  search?: string,
  db: DbClient = prisma,
): Promise<IngredientWithBatchCount[]> => {
  const trimmed = search?.trim();

  return db.ingredient.findMany({
    where: trimmed
      ? {
          OR: [
            { name: { contains: trimmed, mode: "insensitive" } },
            { preferredSupplier: { contains: trimmed, mode: "insensitive" } },
          ],
        }
      : undefined,
    include: ACTIVE_BATCH_COUNT_INCLUDE,
    orderBy: { name: "asc" },
  });
};

export const findIngredientById = (
  id: string,
  db: DbClient = prisma,
): Promise<IngredientWithBatchCount | null> => {
  return db.ingredient.findUnique({
    where: { id },
    include: ACTIVE_BATCH_COUNT_INCLUDE,
  });
};

export const findIngredientByNameInsensitive = (
  name: string,
  db: DbClient = prisma,
): Promise<Ingredient | null> => {
  return db.ingredient.findFirst({
    where: {
      name: {
        equals: name.trim(),
        mode: "insensitive",
      },
    },
  });
};

export const findIngredientsByIds = (
  ids: string[],
  db: DbClient = prisma,
): Promise<Ingredient[]> => {
  if (ids.length === 0) return Promise.resolve([]);
  return db.ingredient.findMany({
    where: {
      id: { in: ids },
    },
  });
};

export const createIngredientRecord = (
  data: CreateIngredientInput,
  db: DbClient = prisma,
): Promise<IngredientWithBatchCount> => {
  return db.ingredient.create({
    data: {
      name: data.name,
      unit: data.unit,
      reorderLevel: roundQty(data.reorderLevel ?? 0),
      currentUnitPrice: roundUnitPrice(data.currentUnitPrice ?? 0),
      preferredSupplier: data.preferredSupplier ?? null,
      alternativeSupplier: data.alternativeSupplier ?? null,
      notes: data.notes ?? null,
    },
    include: ACTIVE_BATCH_COUNT_INCLUDE,
  });
};

export const updateIngredientRecord = (
  id: string,
  data: Prisma.IngredientUpdateInput,
  db: DbClient = prisma,
): Promise<IngredientWithBatchCount> => {
  return db.ingredient.update({
    where: { id },
    data,
    include: ACTIVE_BATCH_COUNT_INCLUDE,
  });
};

/**
 * Recomputes `currentStock` and `reservedStock` on `Ingredient` from its
 * `StockPurchase` batches so aggregate stock always matches FIFO batch totals.
 */
export const syncIngredientTotalsFromBatches = async (
  ingredientId: string,
  db: DbClient = prisma,
): Promise<IngredientWithBatchCount> => {
  const aggregate = await db.stockPurchase.aggregate({
    where: { ingredientId },
    _sum: {
      quantityRemaining: true,
      quantityReserved: true,
    },
  });

  const sumRemaining = roundQty(
    Math.max(0, toNumber(aggregate._sum.quantityRemaining)),
  );
  const sumReserved = roundQty(
    Math.max(0, toNumber(aggregate._sum.quantityReserved)),
  );

  return db.ingredient.update({
    where: { id: ingredientId },
    data: {
      currentStock: sumRemaining,
      reservedStock: sumReserved,
    },
    include: ACTIVE_BATCH_COUNT_INCLUDE,
  });
};
