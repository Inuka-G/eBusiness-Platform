import type { Prisma } from "@prisma/client";
import prisma from "../config/database.js";
import {
  type IngredientFilters,
  type IngredientSummary,
  InventoryError,
  type LowStockAlertItem,
  QUANTITY_EPSILON,
  createIngredientRecord,
  findAllIngredients,
  findIngredientById,
  findIngredientByNameInsensitive,
  findIngredientsByIds,
  formatIngredientSummary,
  parseNonEmptyString,
  roundMoney,
  roundQty,
  roundUnitPrice,
  syncIngredientTotalsFromBatches,
  toNumber,
  updateIngredientRecord,
  validateCreateIngredientInput,
  validateUpdateIngredientInput,
} from "../models/ingredient.model.js";
import {
  type BatchFilters,
  type FifoBatchAllocationPreview,
  type IngredientAvailabilityResult,
  type StockBatchSummary,
  type StockPurchaseWithIngredient,
  createStockMovementRecord,
  createStockPurchaseBatch,
  findFifoBatchesForIngredient,
  findOrderBatchReservations,
  findStockBatches,
  findStockMovements,
  findStockPurchaseById,
  formatStockBatchSummary,
  updateStockPurchaseBatch,
  validateCancelOrderStockInput,
  validateCheckAvailabilityInput,
  validateCreateStockPurchaseInput,
  validateDeductOrderUsageInput,
  validateManualStockAdjustmentInput,
  validateMovementFilters,
  validateReserveOrderStockInput,
} from "../models/stockPurchase.model.js";

export { InventoryError };
export type {
  BatchFilters,
  FifoBatchAllocationPreview,
  IngredientAvailabilityResult,
  IngredientFilters,
  IngredientSummary,
  LowStockAlertItem,
  StockBatchSummary,
};

export interface FifoPreviewResult {
  allocations: FifoBatchAllocationPreview[];
  totalAllocated: number;
  shortfall: number;
  estimatedFifoCost: number;
}

const TRANSACTION_OPTIONS = {
  maxWait: 10_000,
  timeout: 30_000,
} as const;

/**
 * Simulates FIFO batch allocation across purchase batches sorted oldest-first
 * (`purchaseDate ASC`, `createdAt ASC`, `id ASC`) without mutating database state.
 */
export const previewFifoAllocation = (
  batches: StockPurchaseWithIngredient[],
  requiredQuantity: number,
): FifoPreviewResult => {
  let remainingNeed = roundQty(Math.max(0, requiredQuantity));
  const allocations: FifoBatchAllocationPreview[] = [];
  let totalAllocated = 0;

  for (const batch of batches) {
    if (remainingNeed <= QUANTITY_EPSILON) break;

    const batchRemaining = roundQty(toNumber(batch.quantityRemaining));
    const batchReserved = roundQty(toNumber(batch.quantityReserved));
    const batchAvailable = roundQty(Math.max(0, batchRemaining - batchReserved));

    if (batchAvailable <= QUANTITY_EPSILON) continue;

    const take = roundQty(Math.min(remainingNeed, batchAvailable));
    const unitPrice = roundUnitPrice(toNumber(batch.unitPrice));
    const lineCost = roundMoney(take * unitPrice);

    allocations.push({
      stockPurchaseId: batch.id,
      purchaseDate: batch.purchaseDate,
      unitPrice,
      quantityAllocated: take,
      lineCost,
    });

    totalAllocated = roundQty(totalAllocated + take);
    remainingNeed = roundQty(Math.max(0, remainingNeed - take));
  }

  const shortfall = remainingNeed <= QUANTITY_EPSILON ? 0 : roundQty(remainingNeed);
  const estimatedFifoCost = roundMoney(
    allocations.reduce((sum, item) => sum + item.lineCost, 0),
  );

  return {
    allocations,
    totalAllocated,
    shortfall,
    estimatedFifoCost,
  };
};

// ---------------------------------------------------------------------------
// Ingredients CRUD & Stock Availability
// ---------------------------------------------------------------------------

export const listIngredients = async (
  filters: IngredientFilters = {},
): Promise<IngredientSummary[]> => {
  const records = await findAllIngredients(filters.search);
  const summaries = records.map(formatIngredientSummary);

  if (filters.lowStockOnly) {
    return summaries.filter((item) => item.isLowStock);
  }

  return summaries;
};

export const getIngredientById = async (
  ingredientId: string,
  includeDepletedBatches = false,
) => {
  const cleanId = parseNonEmptyString(ingredientId, "ingredientId");
  const ingredient = await findIngredientById(cleanId);

  if (!ingredient) {
    throw new InventoryError(404, "Ingredient not found");
  }

  const [batches, recentMovements] = await Promise.all([
    findFifoBatchesForIngredient(cleanId, !includeDepletedBatches),
    findStockMovements({ ingredientId: cleanId, limit: 20 }),
  ]);

  return {
    ...formatIngredientSummary(ingredient),
    batches: batches.map(formatStockBatchSummary),
    recentMovements,
  };
};

export const createIngredient = async (
  rawInput: unknown,
): Promise<IngredientSummary> => {
  const input = validateCreateIngredientInput(rawInput);

  const existing = await findIngredientByNameInsensitive(input.name);
  if (existing) {
    throw new InventoryError(
      409,
      `Ingredient '${input.name}' already exists`,
    );
  }

  const created = await createIngredientRecord(input);
  return formatIngredientSummary(created);
};

export const updateIngredient = async (
  ingredientId: string,
  rawInput: unknown,
): Promise<IngredientSummary> => {
  const cleanId = parseNonEmptyString(ingredientId, "ingredientId");
  const input = validateUpdateIngredientInput(rawInput);

  const existing = await findIngredientById(cleanId);
  if (!existing) {
    throw new InventoryError(404, "Ingredient not found");
  }

  if (input.name !== undefined) {
    const duplicate = await findIngredientByNameInsensitive(input.name);
    if (duplicate && duplicate.id !== cleanId) {
      throw new InventoryError(
        409,
        `Ingredient '${input.name}' already exists`,
      );
    }
  }

  const updated = await updateIngredientRecord(cleanId, input);
  return formatIngredientSummary(updated);
};

// ---------------------------------------------------------------------------
// Stock Purchases & Purchase Batches (FIFO)
// ---------------------------------------------------------------------------

export const recordStockPurchase = async (
  rawInput: unknown,
  recordedById?: string,
): Promise<{ batch: StockBatchSummary; ingredient: IngredientSummary }> => {
  const input = validateCreateStockPurchaseInput(rawInput);
  const effectiveRecordedById = input.recordedById ?? recordedById ?? null;

  const { batch, updatedIngredient } = await prisma.$transaction(async (tx) => {
    const ingredient = await findIngredientById(input.ingredientId, tx);
    if (!ingredient) {
      throw new InventoryError(404, "Ingredient not found");
    }

    const createdBatch = await createStockPurchaseBatch(
      {
        ...input,
        recordedById: effectiveRecordedById,
      },
      tx,
    );

    const movementNotes =
      input.notes ??
      (input.supplierName
        ? `Purchased from ${input.supplierName}`
        : "Stock purchase recorded");

    await createStockMovementRecord(
      {
        ingredientId: input.ingredientId,
        stockPurchaseId: createdBatch.id,
        type: "PURCHASE",
        quantity: input.quantity,
        unitPriceAtTime: input.unitPrice,
        notes: movementNotes,
      },
      tx,
    );

    // Keep currentUnitPrice aligned with the chronologically newest purchase
    // so back-dated historical receipts don't overwrite a newer market price.
    const latestBatch = await tx.stockPurchase.findFirst({
      where: { ingredientId: input.ingredientId },
      orderBy: [{ purchaseDate: "desc" }, { createdAt: "desc" }],
      select: { unitPrice: true },
    });

    if (latestBatch) {
      await tx.ingredient.update({
        where: { id: input.ingredientId },
        data: {
          currentUnitPrice: roundUnitPrice(toNumber(latestBatch.unitPrice)),
        },
      });
    }

    const syncedIngredient = await syncIngredientTotalsFromBatches(
      input.ingredientId,
      tx,
    );

    return {
      batch: createdBatch,
      updatedIngredient: syncedIngredient,
    };
  }, TRANSACTION_OPTIONS);

  return {
    batch: formatStockBatchSummary(batch),
    ingredient: formatIngredientSummary(updatedIngredient),
  };
};

export const listPurchaseBatches = async (
  filters: BatchFilters = {},
): Promise<StockBatchSummary[]> => {
  if (filters.ingredientId) {
    const cleanId = parseNonEmptyString(filters.ingredientId, "ingredientId");
    const ingredient = await findIngredientById(cleanId);
    if (!ingredient) {
      throw new InventoryError(404, "Ingredient not found");
    }
    filters = { ...filters, ingredientId: cleanId };
  }

  const batches = await findStockBatches(filters);
  return batches.map(formatStockBatchSummary);
};

export const getIngredientBatches = async (
  ingredientId: string,
  includeDepleted = false,
): Promise<{ ingredient: IngredientSummary; batches: StockBatchSummary[] }> => {
  const cleanId = parseNonEmptyString(ingredientId, "ingredientId");
  const ingredient = await findIngredientById(cleanId);

  if (!ingredient) {
    throw new InventoryError(404, "Ingredient not found");
  }

  const batches = await findFifoBatchesForIngredient(cleanId, !includeDepleted);

  return {
    ingredient: formatIngredientSummary(ingredient),
    batches: batches.map(formatStockBatchSummary),
  };
};

// ---------------------------------------------------------------------------
// Low-Stock Alerts
// ---------------------------------------------------------------------------

export const getLowStockAlerts = async (): Promise<{
  summary: {
    totalAlerts: number;
    outOfStockCount: number;
    lowStockCount: number;
  };
  alerts: LowStockAlertItem[];
}> => {
  const records = await findAllIngredients();
  const alerts: LowStockAlertItem[] = records
    .map(formatIngredientSummary)
    .filter(
      (item): item is IngredientSummary & { alertLevel: "LOW_STOCK" | "OUT_OF_STOCK" } =>
        item.isLowStock && item.alertLevel !== "OK",
    )
    .map((item) => ({
      ingredientId: item.id,
      ingredientName: item.name,
      unit: item.unit,
      currentStock: item.currentStock,
      reservedStock: item.reservedStock,
      availableStock: item.availableStock,
      reorderLevel: item.reorderLevel,
      shortfall: item.shortfall,
      alertLevel: item.alertLevel,
      currentUnitPrice: item.currentUnitPrice,
      preferredSupplier: item.preferredSupplier,
      alternativeSupplier: item.alternativeSupplier,
    }))
    .sort((a, b) => {
      if (a.alertLevel !== b.alertLevel) {
        return a.alertLevel === "OUT_OF_STOCK" ? -1 : 1;
      }
      if (b.shortfall !== a.shortfall) {
        return b.shortfall - a.shortfall;
      }
      return a.ingredientName.localeCompare(b.ingredientName);
    });

  const outOfStockCount = alerts.filter(
    (item) => item.alertLevel === "OUT_OF_STOCK",
  ).length;

  return {
    summary: {
      totalAlerts: alerts.length,
      outOfStockCount,
      lowStockCount: alerts.length - outOfStockCount,
    },
    alerts,
  };
};

// ---------------------------------------------------------------------------
// FIFO Stock Availability & Cost Preview
// ---------------------------------------------------------------------------

export const checkStockAvailability = async (
  rawInput: unknown,
): Promise<{
  isAllSufficient: boolean;
  totalEstimatedFifoCost: number;
  shortages: IngredientAvailabilityResult[];
  items: IngredientAvailabilityResult[];
}> => {
  const input = validateCheckAvailabilityInput(rawInput);
  const requirements = new Map<string, number>();

  if (input.items) {
    for (const item of input.items) {
      requirements.set(
        item.ingredientId,
        roundQty((requirements.get(item.ingredientId) ?? 0) + item.quantity),
      );
    }
  }

  if (input.productId) {
    const product = await prisma.product.findUnique({
      where: { id: input.productId },
      include: { recipeItems: true },
    });

    if (!product) {
      throw new InventoryError(404, "Product not found");
    }

    if (product.recipeItems.length === 0) {
      throw new InventoryError(
        400,
        `Product '${product.name}' has no recipe ingredients configured`,
      );
    }

    const multiplier = input.productQuantity ?? 1;
    for (const recipeItem of product.recipeItems) {
      const scaledQty = roundQty(toNumber(recipeItem.quantity) * multiplier);
      requirements.set(
        recipeItem.ingredientId,
        roundQty((requirements.get(recipeItem.ingredientId) ?? 0) + scaledQty),
      );
    }
  }

  const ingredientIds = Array.from(requirements.keys());
  const ingredients = await findIngredientsByIds(ingredientIds);
  const ingredientMap = new Map(ingredients.map((item) => [item.id, item]));

  const missingIds = ingredientIds.filter((id) => !ingredientMap.has(id));
  if (missingIds.length > 0) {
    throw new InventoryError(
      404,
      `Ingredient(s) not found: ${missingIds.join(", ")}`,
      { missingIds },
    );
  }

  const results: IngredientAvailabilityResult[] = [];

  for (const [ingredientId, requiredQuantity] of requirements.entries()) {
    const ingredient = ingredientMap.get(ingredientId)!;
    const summary = formatIngredientSummary(ingredient);
    const batches = await findFifoBatchesForIngredient(ingredientId, true);
    const preview = previewFifoAllocation(batches, requiredQuantity);

    results.push({
      ingredientId: ingredient.id,
      ingredientName: ingredient.name,
      unit: ingredient.unit,
      requiredQuantity,
      currentStock: summary.currentStock,
      reservedStock: summary.reservedStock,
      availableStock: summary.availableStock,
      isSufficient: preview.shortfall <= QUANTITY_EPSILON,
      shortfall: preview.shortfall,
      estimatedFifoCost: preview.estimatedFifoCost,
      allocations: preview.allocations,
    });
  }

  const shortages = results.filter((item) => !item.isSufficient);
  const totalEstimatedFifoCost = roundMoney(
    results.reduce((sum, item) => sum + item.estimatedFifoCost, 0),
  );

  return {
    isAllSufficient: shortages.length === 0,
    totalEstimatedFifoCost,
    shortages,
    items: results,
  };
};

// ---------------------------------------------------------------------------
// Order Stock Reservations (FIFO)
// ---------------------------------------------------------------------------

export const reserveStockForOrder = async (rawInput: unknown) => {
  const input = validateReserveOrderStockInput(rawInput);

  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: input.orderId },
      include: {
        items: {
          include: {
            product: {
              include: {
                recipeItems: true,
              },
            },
          },
        },
        quotation: {
          include: {
            ingredients: true,
          },
        },
        ingredientUsages: {
          include: {
            batchReservations: true,
          },
        },
      },
    });

    if (!order) {
      throw new InventoryError(404, "Order not found");
    }

    if (order.status === "CANCELLED" || order.status === "DELIVERED") {
      throw new InventoryError(
        409,
        `Cannot reserve inventory for an order with status '${order.status}'`,
      );
    }

    if (
      order.orderType === "CUSTOM" &&
      (order.status === "PENDING_REVIEW" || order.status === "QUOTED")
    ) {
      throw new InventoryError(
        409,
        "Custom orders cannot reserve inventory until the quotation is accepted and the order is confirmed",
      );
    }

    const hasActiveOrDeductedUsage = order.ingredientUsages.some(
      (usage) =>
        usage.isDeducted ||
        usage.batchReservations.some(
          (res) => res.status === "RESERVED" || res.status === "DEDUCTED",
        ),
    );

    if (hasActiveOrDeductedUsage) {
      throw new InventoryError(
        409,
        "Stock is already reserved or deducted for this order",
      );
    }

    const requirements = new Map<string, number>();

    if (input.items && input.items.length > 0) {
      for (const item of input.items) {
        requirements.set(
          item.ingredientId,
          roundQty((requirements.get(item.ingredientId) ?? 0) + item.quantity),
        );
      }
    } else if (
      order.orderType === "CUSTOM" &&
      order.quotation &&
      order.quotation.ingredients.length > 0
    ) {
      for (const qItem of order.quotation.ingredients) {
        const qty = roundQty(toNumber(qItem.quantity));
        if (qty > QUANTITY_EPSILON) {
          requirements.set(
            qItem.ingredientId,
            roundQty((requirements.get(qItem.ingredientId) ?? 0) + qty),
          );
        }
      }
    } else {
      for (const orderItem of order.items) {
        const recipeItems = orderItem.product?.recipeItems ?? [];
        for (const recipeItem of recipeItems) {
          const qty = roundQty(toNumber(recipeItem.quantity) * orderItem.quantity);
          if (qty > QUANTITY_EPSILON) {
            requirements.set(
              recipeItem.ingredientId,
              roundQty((requirements.get(recipeItem.ingredientId) ?? 0) + qty),
            );
          }
        }
      }
    }

    if (requirements.size === 0) {
      throw new InventoryError(
        400,
        "No ingredient requirements found for this order; provide items or configure product recipes / quotation ingredients",
      );
    }

    const ingredientIds = Array.from(requirements.keys());
    const ingredients = await findIngredientsByIds(ingredientIds, tx);
    const ingredientMap = new Map(ingredients.map((item) => [item.id, item]));

    const missingIds = ingredientIds.filter((id) => !ingredientMap.has(id));
    if (missingIds.length > 0) {
      throw new InventoryError(
        404,
        `Ingredient(s) not found: ${missingIds.join(", ")}`,
        { missingIds },
      );
    }

    const plannedAllocations = new Map<
      string,
      {
        requiredQuantity: number;
        batches: StockPurchaseWithIngredient[];
        preview: FifoPreviewResult;
      }
    >();
    const shortages: IngredientAvailabilityResult[] = [];

    for (const [ingredientId, requiredQuantity] of requirements.entries()) {
      const ingredient = ingredientMap.get(ingredientId)!;
      const summary = formatIngredientSummary(ingredient);
      const batches = await findFifoBatchesForIngredient(ingredientId, true, tx);
      const preview = previewFifoAllocation(batches, requiredQuantity);

      if (preview.shortfall > QUANTITY_EPSILON) {
        shortages.push({
          ingredientId: ingredient.id,
          ingredientName: ingredient.name,
          unit: ingredient.unit,
          requiredQuantity,
          currentStock: summary.currentStock,
          reservedStock: summary.reservedStock,
          availableStock: summary.availableStock,
          isSufficient: false,
          shortfall: preview.shortfall,
          estimatedFifoCost: preview.estimatedFifoCost,
          allocations: preview.allocations,
        });
      } else {
        plannedAllocations.set(ingredientId, {
          requiredQuantity,
          batches,
          preview,
        });
      }
    }

    if (shortages.length > 0) {
      throw new InventoryError(
        409,
        "Insufficient available stock to reserve order",
        { shortages },
      );
    }

    const reservedItems: Array<{
      ingredientId: string;
      ingredientName: string;
      unit: string;
      reservedQuantity: number;
      averageUnitCost: number;
      estimatedFifoCost: number;
      allocations: FifoBatchAllocationPreview[];
    }> = [];
    const affectedIngredients: IngredientSummary[] = [];

    for (const [ingredientId, plan] of plannedAllocations.entries()) {
      const ingredient = ingredientMap.get(ingredientId)!;
      const { requiredQuantity, batches, preview } = plan;
      const batchById = new Map(batches.map((b) => [b.id, b]));

      const rawTotalCost = preview.allocations.reduce(
        (sum, alloc) => sum + alloc.quantityAllocated * alloc.unitPrice,
        0,
      );
      const avgUnitCost = roundUnitPrice(rawTotalCost / requiredQuantity);

      const usage = await tx.orderIngredientUsage.upsert({
        where: {
          orderId_ingredientId: {
            orderId: order.id,
            ingredientId,
          },
        },
        update: {
          reservedQuantity: requiredQuantity,
          actualQuantity: null,
          unitCost: avgUnitCost,
          isDeducted: false,
        },
        create: {
          orderId: order.id,
          ingredientId,
          reservedQuantity: requiredQuantity,
          actualQuantity: null,
          unitCost: avgUnitCost,
          isDeducted: false,
        },
      });

      await tx.stockBatchReservation.deleteMany({
        where: {
          orderIngredientUsageId: usage.id,
          status: { in: ["RELEASED", "WASTED"] },
        },
      });

      for (const alloc of preview.allocations) {
        const batch = batchById.get(alloc.stockPurchaseId)!;
        const newReserved = roundQty(
          toNumber(batch.quantityReserved) + alloc.quantityAllocated,
        );

        await updateStockPurchaseBatch(
          batch.id,
          { quantityReserved: newReserved },
          tx,
        );

        await tx.stockBatchReservation.create({
          data: {
            orderId: order.id,
            orderIngredientUsageId: usage.id,
            stockPurchaseId: batch.id,
            quantityReserved: alloc.quantityAllocated,
            unitCost: alloc.unitPrice,
            status: "RESERVED",
          },
        });

        await createStockMovementRecord(
          {
            ingredientId,
            stockPurchaseId: batch.id,
            orderId: order.id,
            type: "RESERVE",
            quantity: alloc.quantityAllocated,
            unitPriceAtTime: alloc.unitPrice,
            notes: input.notes ?? `Reserved for order ${order.orderNumber}`,
          },
          tx,
        );
      }

      const synced = await syncIngredientTotalsFromBatches(ingredientId, tx);
      affectedIngredients.push(formatIngredientSummary(synced));

      reservedItems.push({
        ingredientId: ingredient.id,
        ingredientName: ingredient.name,
        unit: ingredient.unit,
        reservedQuantity: requiredQuantity,
        averageUnitCost: avgUnitCost,
        estimatedFifoCost: preview.estimatedFifoCost,
        allocations: preview.allocations,
      });
    }

    const totalEstimatedFifoCost = roundMoney(
      reservedItems.reduce((sum, item) => sum + item.estimatedFifoCost, 0),
    );

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      totalEstimatedFifoCost,
      reservedItems,
      affectedIngredients,
    };
  }, TRANSACTION_OPTIONS);
};

export const getOrderReservations = async (orderId: string) => {
  const cleanOrderId = parseNonEmptyString(orderId, "orderId");

  const order = await prisma.order.findUnique({
    where: { id: cleanOrderId },
    select: {
      id: true,
      orderNumber: true,
      status: true,
    },
  });

  if (!order) {
    throw new InventoryError(404, "Order not found");
  }

  const usages = await prisma.orderIngredientUsage.findMany({
    where: { orderId: cleanOrderId },
    include: {
      ingredient: {
        select: {
          id: true,
          name: true,
          unit: true,
        },
      },
      batchReservations: {
        include: {
          stockPurchase: {
            select: {
              id: true,
              purchaseDate: true,
              unitPrice: true,
              supplierName: true,
              quantityRemaining: true,
              quantityReserved: true,
            },
          },
        },
        orderBy: [
          { stockPurchase: { purchaseDate: "asc" } },
          { createdAt: "asc" },
        ],
      },
    },
    orderBy: {
      ingredient: { name: "asc" },
    },
  });

  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    orderStatus: order.status,
    usages: usages.map((usage) => ({
      id: usage.id,
      ingredientId: usage.ingredientId,
      ingredientName: usage.ingredient.name,
      unit: usage.ingredient.unit,
      reservedQuantity: roundQty(toNumber(usage.reservedQuantity)),
      actualQuantity:
        usage.actualQuantity !== null
          ? roundQty(toNumber(usage.actualQuantity))
          : null,
      unitCost: roundUnitPrice(toNumber(usage.unitCost)),
      isDeducted: usage.isDeducted,
      batchReservations: usage.batchReservations.map((res) => ({
        id: res.id,
        stockPurchaseId: res.stockPurchaseId,
        purchaseDate: res.stockPurchase.purchaseDate,
        supplierName: res.stockPurchase.supplierName,
        quantityReserved: roundQty(toNumber(res.quantityReserved)),
        quantityUsed:
          res.quantityUsed !== null
            ? roundQty(toNumber(res.quantityUsed))
            : null,
        unitCost: roundUnitPrice(toNumber(res.unitCost)),
        status: res.status,
      })),
    })),
  };
};

// ---------------------------------------------------------------------------
// Actual Usage Deduction (After Preparation - FIFO)
// ---------------------------------------------------------------------------

export const deductActualUsageForOrder = async (rawInput: unknown) => {
  const input = validateDeductOrderUsageInput(rawInput);

  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: input.orderId },
      include: {
        ingredientUsages: {
          include: {
            ingredient: true,
            batchReservations: {
              include: {
                stockPurchase: true,
              },
              orderBy: [
                { stockPurchase: { purchaseDate: "asc" } },
                { createdAt: "asc" },
              ],
            },
          },
        },
      },
    });

    if (!order) {
      throw new InventoryError(404, "Order not found");
    }

    if (order.status === "CANCELLED") {
      throw new InventoryError(
        409,
        "Cannot deduct usage for a cancelled order",
      );
    }

    const pendingUsages = order.ingredientUsages.filter((u) => !u.isDeducted);

    if (order.ingredientUsages.length > 0 && pendingUsages.length === 0) {
      throw new InventoryError(
        409,
        "Actual ingredient usage has already been deducted for this order",
      );
    }

    if (
      order.ingredientUsages.length === 0 &&
      (!input.items || input.items.length === 0)
    ) {
      throw new InventoryError(
        400,
        "No reserved or specified ingredients to deduct for this order",
      );
    }

    const overrideMap = new Map(
      (input.items ?? []).map((item) => [item.ingredientId, item]),
    );

    interface DeductionTarget {
      usageId: string;
      ingredientId: string;
      ingredientName: string;
      unit: string;
      reservedQuantity: number;
      actualQuantity: number;
      existingUnitCost: number;
      itemNotes: string | null;
      reservedBatches: (typeof pendingUsages)[number]["batchReservations"];
    }

    const targets: DeductionTarget[] = [];

    for (const usage of pendingUsages) {
      const override = overrideMap.get(usage.ingredientId);
      const reservedQty = roundQty(toNumber(usage.reservedQuantity));
      const actualQty = override
        ? override.actualQuantity
        : reservedQty;

      targets.push({
        usageId: usage.id,
        ingredientId: usage.ingredientId,
        ingredientName: usage.ingredient.name,
        unit: usage.ingredient.unit,
        reservedQuantity: reservedQty,
        actualQuantity: actualQty,
        existingUnitCost: roundUnitPrice(toNumber(usage.unitCost)),
        itemNotes: override?.notes ?? null,
        reservedBatches: usage.batchReservations.filter(
          (res) => res.status === "RESERVED",
        ),
      });
      overrideMap.delete(usage.ingredientId);
    }

    // Handle extra ingredients reported at preparation time that weren't originally reserved
    const extraIngredientIds = Array.from(overrideMap.keys());
    if (extraIngredientIds.length > 0) {
      const extraIngredients = await findIngredientsByIds(extraIngredientIds, tx);
      const extraMap = new Map(extraIngredients.map((item) => [item.id, item]));
      const missingExtras = extraIngredientIds.filter((id) => !extraMap.has(id));

      if (missingExtras.length > 0) {
        throw new InventoryError(
          404,
          `Ingredient(s) not found: ${missingExtras.join(", ")}`,
          { missingIds: missingExtras },
        );
      }

      for (const [ingredientId, item] of overrideMap.entries()) {
        const alreadyDeductedUsage = order.ingredientUsages.find(
          (u) => u.ingredientId === ingredientId && u.isDeducted,
        );
        if (alreadyDeductedUsage) {
          throw new InventoryError(
            409,
            `Usage for ingredient '${alreadyDeductedUsage.ingredient.name}' is already deducted for this order`,
          );
        }

        const ingredient = extraMap.get(ingredientId)!;
        const createdUsage = await tx.orderIngredientUsage.create({
          data: {
            orderId: order.id,
            ingredientId,
            reservedQuantity: 0,
            actualQuantity: null,
            unitCost: roundUnitPrice(toNumber(ingredient.currentUnitPrice)),
            isDeducted: false,
          },
        });

        targets.push({
          usageId: createdUsage.id,
          ingredientId: ingredient.id,
          ingredientName: ingredient.name,
          unit: ingredient.unit,
          reservedQuantity: 0,
          actualQuantity: item.actualQuantity,
          existingUnitCost: roundUnitPrice(toNumber(ingredient.currentUnitPrice)),
          itemNotes: item.notes ?? null,
          reservedBatches: [],
        });
      }
    }

    const deductedItems: Array<{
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
    }> = [];
    const lowStockAlertsTriggered: IngredientSummary[] = [];

    for (const target of targets) {
      let remainingToDeduct = target.actualQuantity;
      let rawLineCost = 0;
      const batchDeductions: Array<{
        stockPurchaseId: string;
        quantityDeducted: number;
        quantityReleased: number;
        unitCost: number;
        lineCost: number;
      }> = [];

      // Pass A: consume reserved FIFO batches first, releasing any unused portion
      for (const res of target.reservedBatches) {
        const resQty = roundQty(toNumber(res.quantityReserved));
        const unitCost = roundUnitPrice(toNumber(res.unitCost));
        const usedFromBatch = roundQty(Math.min(remainingToDeduct, resQty));
        const unusedReserved = roundQty(Math.max(0, resQty - usedFromBatch));

        const latestBatch = await tx.stockPurchase.findUniqueOrThrow({
          where: { id: res.stockPurchaseId },
        });

        await updateStockPurchaseBatch(
          latestBatch.id,
          {
            quantityRemaining: roundQty(
              Math.max(0, toNumber(latestBatch.quantityRemaining) - usedFromBatch),
            ),
            quantityReserved: roundQty(
              Math.max(0, toNumber(latestBatch.quantityReserved) - resQty),
            ),
          },
          tx,
        );

        await tx.stockBatchReservation.update({
          where: { id: res.id },
          data: {
            quantityUsed: usedFromBatch,
            status: usedFromBatch > QUANTITY_EPSILON ? "DEDUCTED" : "RELEASED",
          },
        });

        if (usedFromBatch > QUANTITY_EPSILON) {
          const lineCost = roundMoney(usedFromBatch * unitCost);
          rawLineCost += usedFromBatch * unitCost;

          await createStockMovementRecord(
            {
              ingredientId: target.ingredientId,
              stockPurchaseId: res.stockPurchaseId,
              orderId: order.id,
              type: "DEDUCT_USAGE",
              quantity: usedFromBatch,
              unitPriceAtTime: unitCost,
              notes:
                target.itemNotes ??
                input.notes ??
                `Actual usage deducted for order ${order.orderNumber}`,
            },
            tx,
          );

          batchDeductions.push({
            stockPurchaseId: res.stockPurchaseId,
            quantityDeducted: usedFromBatch,
            quantityReleased: unusedReserved,
            unitCost,
            lineCost,
          });
        } else if (unusedReserved > QUANTITY_EPSILON) {
          batchDeductions.push({
            stockPurchaseId: res.stockPurchaseId,
            quantityDeducted: 0,
            quantityReleased: unusedReserved,
            unitCost,
            lineCost: 0,
          });
        }

        if (unusedReserved > QUANTITY_EPSILON) {
          await createStockMovementRecord(
            {
              ingredientId: target.ingredientId,
              stockPurchaseId: res.stockPurchaseId,
              orderId: order.id,
              type: "RELEASE_RESERVATION",
              quantity: unusedReserved,
              unitPriceAtTime: unitCost,
              notes:
                target.itemNotes ??
                input.notes ??
                `Unused reserved stock released after preparation for order ${order.orderNumber}`,
            },
            tx,
          );
        }

        remainingToDeduct = roundQty(Math.max(0, remainingToDeduct - usedFromBatch));
      }

      // Pass B: if actual usage exceeded reserved quantity, draw from next oldest available FIFO batches
      if (remainingToDeduct > QUANTITY_EPSILON) {
        const freshBatches = await findFifoBatchesForIngredient(
          target.ingredientId,
          true,
          tx,
        );
        const extraPreview = previewFifoAllocation(freshBatches, remainingToDeduct);

        if (extraPreview.shortfall > QUANTITY_EPSILON) {
          throw new InventoryError(
            409,
            `Insufficient available stock for extra actual usage of '${target.ingredientName}'`,
            {
              ingredientId: target.ingredientId,
              shortfall: extraPreview.shortfall,
            },
          );
        }

        for (const alloc of extraPreview.allocations) {
          const latestBatch = await tx.stockPurchase.findUniqueOrThrow({
            where: { id: alloc.stockPurchaseId },
          });

          await updateStockPurchaseBatch(
            latestBatch.id,
            {
              quantityRemaining: roundQty(
                Math.max(
                  0,
                  toNumber(latestBatch.quantityRemaining) - alloc.quantityAllocated,
                ),
              ),
            },
            tx,
          );

          const existingBatchRes = await tx.stockBatchReservation.findUnique({
            where: {
              orderIngredientUsageId_stockPurchaseId: {
                orderIngredientUsageId: target.usageId,
                stockPurchaseId: alloc.stockPurchaseId,
              },
            },
          });

          if (existingBatchRes) {
            await tx.stockBatchReservation.update({
              where: { id: existingBatchRes.id },
              data: {
                quantityUsed: roundQty(
                  toNumber(existingBatchRes.quantityUsed) + alloc.quantityAllocated,
                ),
                unitCost: alloc.unitPrice,
                status: "DEDUCTED",
              },
            });
          } else {
            await tx.stockBatchReservation.create({
              data: {
                orderId: order.id,
                orderIngredientUsageId: target.usageId,
                stockPurchaseId: alloc.stockPurchaseId,
                quantityReserved: 0,
                quantityUsed: alloc.quantityAllocated,
                unitCost: alloc.unitPrice,
                status: "DEDUCTED",
              },
            });
          }

          rawLineCost += alloc.quantityAllocated * alloc.unitPrice;

          await createStockMovementRecord(
            {
              ingredientId: target.ingredientId,
              stockPurchaseId: alloc.stockPurchaseId,
              orderId: order.id,
              type: "DEDUCT_USAGE",
              quantity: alloc.quantityAllocated,
              unitPriceAtTime: alloc.unitPrice,
              notes:
                target.itemNotes ??
                input.notes ??
                `Additional actual usage deducted (FIFO) for order ${order.orderNumber}`,
            },
            tx,
          );

          batchDeductions.push({
            stockPurchaseId: alloc.stockPurchaseId,
            quantityDeducted: alloc.quantityAllocated,
            quantityReleased: 0,
            unitCost: alloc.unitPrice,
            lineCost: alloc.lineCost,
          });
        }
      }

      const avgActualUnitCost =
        target.actualQuantity > QUANTITY_EPSILON
          ? roundUnitPrice(rawLineCost / target.actualQuantity)
          : target.existingUnitCost;

      await tx.orderIngredientUsage.update({
        where: { id: target.usageId },
        data: {
          actualQuantity: target.actualQuantity,
          unitCost: avgActualUnitCost,
          isDeducted: true,
        },
      });

      const synced = await syncIngredientTotalsFromBatches(target.ingredientId, tx);
      const summary = formatIngredientSummary(synced);
      if (summary.isLowStock) {
        lowStockAlertsTriggered.push(summary);
      }

      deductedItems.push({
        ingredientId: target.ingredientId,
        ingredientName: target.ingredientName,
        unit: target.unit,
        reservedQuantity: target.reservedQuantity,
        actualQuantity: target.actualQuantity,
        variance: roundQty(target.actualQuantity - target.reservedQuantity),
        actualCost: roundMoney(rawLineCost),
        batchDeductions,
      });
    }

    const totalActualIngredientCost = roundMoney(
      deductedItems.reduce((sum, item) => sum + item.actualCost, 0),
    );

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      totalActualIngredientCost,
      deductedItems,
      lowStockAlertsTriggered,
    };
  }, TRANSACTION_OPTIONS);
};

// ---------------------------------------------------------------------------
// Cancellation Adjustments
// ---------------------------------------------------------------------------

export const adjustStockForCancelledOrder = async (rawInput: unknown) => {
  const input = validateCancelOrderStockInput(rawInput);

  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: input.orderId },
      select: {
        id: true,
        orderNumber: true,
        status: true,
      },
    });

    if (!order) {
      throw new InventoryError(404, "Order not found");
    }

    const activeReservations = await findOrderBatchReservations(
      order.id,
      "RESERVED",
      tx,
    );

    if (activeReservations.length === 0) {
      return {
        orderId: order.id,
        orderNumber: order.orderNumber,
        mode: input.mode,
        alreadyReleased: true,
        totalWastedCost: 0,
        adjustments: [],
        affectedIngredients: [],
      };
    }

    const groupedByIngredient = new Map<
      string,
      {
        orderIngredientUsageId: string;
        totalReserved: number;
        reservations: typeof activeReservations;
      }
    >();

    for (const res of activeReservations) {
      const ingredientId = res.orderIngredientUsage.ingredientId;
      const existing = groupedByIngredient.get(ingredientId);
      const resQty = roundQty(toNumber(res.quantityReserved));

      if (existing) {
        existing.totalReserved = roundQty(existing.totalReserved + resQty);
        existing.reservations.push(res);
      } else {
        groupedByIngredient.set(ingredientId, {
          orderIngredientUsageId: res.orderIngredientUsageId,
          totalReserved: resQty,
          reservations: [res],
        });
      }
    }

    const wastedMap = new Map<
      string,
      { wastedQuantity: number; notes: string | null }
    >();

    if (input.mode === "PARTIAL_WASTE" && input.wastedItems) {
      for (const item of input.wastedItems) {
        const group = groupedByIngredient.get(item.ingredientId);
        if (!group) {
          throw new InventoryError(
            400,
            `Ingredient '${item.ingredientId}' does not have an active reservation on this order`,
          );
        }
        if (item.wastedQuantity > group.totalReserved + QUANTITY_EPSILON) {
          throw new InventoryError(
            400,
            `wastedQuantity (${item.wastedQuantity}) exceeds reserved quantity (${group.totalReserved}) for ingredient '${item.ingredientId}'`,
          );
        }
        wastedMap.set(item.ingredientId, {
          wastedQuantity: item.wastedQuantity,
          notes: item.notes ?? null,
        });
      }
    }

    const adjustments: Array<{
      ingredientId: string;
      ingredientName: string;
      unit: string;
      reservedQuantity: number;
      wastedQuantity: number;
      releasedQuantity: number;
      wastedCost: number;
    }> = [];
    const affectedIngredients: IngredientSummary[] = [];

    for (const [ingredientId, group] of groupedByIngredient.entries()) {
      const wasteEntry = wastedMap.get(ingredientId);
      let remainingWaste = wasteEntry ? wasteEntry.wastedQuantity : 0;
      let totalWasted = 0;
      let totalReleased = 0;
      let rawWastedCost = 0;

      for (const res of group.reservations) {
        const resQty = roundQty(toNumber(res.quantityReserved));
        const unitCost = roundUnitPrice(toNumber(res.unitCost));
        const wasteFromBatch = roundQty(Math.min(remainingWaste, resQty));
        const releaseFromBatch = roundQty(Math.max(0, resQty - wasteFromBatch));

        const latestBatch = await tx.stockPurchase.findUniqueOrThrow({
          where: { id: res.stockPurchaseId },
        });

        await updateStockPurchaseBatch(
          latestBatch.id,
          {
            quantityReserved: roundQty(
              Math.max(0, toNumber(latestBatch.quantityReserved) - resQty),
            ),
            quantityRemaining: roundQty(
              Math.max(
                0,
                toNumber(latestBatch.quantityRemaining) - wasteFromBatch,
              ),
            ),
          },
          tx,
        );

        await tx.stockBatchReservation.update({
          where: { id: res.id },
          data: {
            quantityUsed: wasteFromBatch,
            status: wasteFromBatch > QUANTITY_EPSILON ? "WASTED" : "RELEASED",
          },
        });

        if (wasteFromBatch > QUANTITY_EPSILON) {
          rawWastedCost += wasteFromBatch * unitCost;
          totalWasted = roundQty(totalWasted + wasteFromBatch);

          await createStockMovementRecord(
            {
              ingredientId,
              stockPurchaseId: res.stockPurchaseId,
              orderId: order.id,
              type: "WASTAGE",
              quantity: wasteFromBatch,
              unitPriceAtTime: unitCost,
              notes:
                wasteEntry?.notes ??
                input.notes ??
                `Partial preparation wastage on cancelled order ${order.orderNumber}`,
            },
            tx,
          );
        }

        if (releaseFromBatch > QUANTITY_EPSILON) {
          totalReleased = roundQty(totalReleased + releaseFromBatch);

          await createStockMovementRecord(
            {
              ingredientId,
              stockPurchaseId: res.stockPurchaseId,
              orderId: order.id,
              type: "RELEASE_RESERVATION",
              quantity: releaseFromBatch,
              unitPriceAtTime: unitCost,
              notes:
                input.notes ??
                `Reservation released on cancelled order ${order.orderNumber}`,
            },
            tx,
          );
        }

        remainingWaste = roundQty(Math.max(0, remainingWaste - wasteFromBatch));
      }

      await tx.orderIngredientUsage.update({
        where: { id: group.orderIngredientUsageId },
        data: {
          actualQuantity: totalWasted,
          isDeducted: totalWasted > QUANTITY_EPSILON,
        },
      });

      const synced = await syncIngredientTotalsFromBatches(ingredientId, tx);
      const summary = formatIngredientSummary(synced);
      affectedIngredients.push(summary);

      adjustments.push({
        ingredientId,
        ingredientName: summary.name,
        unit: summary.unit,
        reservedQuantity: group.totalReserved,
        wastedQuantity: totalWasted,
        releasedQuantity: totalReleased,
        wastedCost: roundMoney(rawWastedCost),
      });
    }

    const totalWastedCost = roundMoney(
      adjustments.reduce((sum, item) => sum + item.wastedCost, 0),
    );

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      mode: input.mode,
      alreadyReleased: false,
      totalWastedCost,
      adjustments,
      affectedIngredients,
    };
  }, TRANSACTION_OPTIONS);
};

// ---------------------------------------------------------------------------
// Manual Stock Adjustments, Wastage & Audit Movements
// ---------------------------------------------------------------------------

export const recordManualStockAdjustment = async (
  rawInput: unknown,
  recordedById?: string,
) => {
  const input = validateManualStockAdjustmentInput(rawInput);

  return prisma.$transaction(async (tx) => {
    const ingredient = await findIngredientById(input.ingredientId, tx);
    if (!ingredient) {
      throw new InventoryError(404, "Ingredient not found");
    }

    const affectedBatches: Array<{
      stockPurchaseId: string;
      quantityChanged: number;
      unitPrice: number;
    }> = [];

    if (input.direction === "DECREASE") {
      if (input.stockPurchaseId) {
        const batch = await findStockPurchaseById(input.stockPurchaseId, tx);
        if (!batch) {
          throw new InventoryError(404, "Stock purchase batch not found");
        }
        if (batch.ingredientId !== ingredient.id) {
          throw new InventoryError(
            400,
            "Stock purchase batch does not belong to the specified ingredient",
          );
        }

        const available = roundQty(
          Math.max(
            0,
            toNumber(batch.quantityRemaining) - toNumber(batch.quantityReserved),
          ),
        );

        if (available < input.quantity - QUANTITY_EPSILON) {
          throw new InventoryError(
            409,
            `Insufficient unreserved stock in batch '${batch.id}' (available: ${available}, requested: ${input.quantity})`,
          );
        }

        const unitPrice = roundUnitPrice(toNumber(batch.unitPrice));
        await updateStockPurchaseBatch(
          batch.id,
          {
            quantityRemaining: roundQty(
              Math.max(0, toNumber(batch.quantityRemaining) - input.quantity),
            ),
          },
          tx,
        );

        await createStockMovementRecord(
          {
            ingredientId: ingredient.id,
            stockPurchaseId: batch.id,
            type: input.type,
            quantity: input.quantity,
            unitPriceAtTime: unitPrice,
            notes: input.notes,
          },
          tx,
        );

        affectedBatches.push({
          stockPurchaseId: batch.id,
          quantityChanged: -input.quantity,
          unitPrice,
        });
      } else {
        const batches = await findFifoBatchesForIngredient(
          ingredient.id,
          true,
          tx,
        );
        const preview = previewFifoAllocation(batches, input.quantity);

        if (preview.shortfall > QUANTITY_EPSILON) {
          throw new InventoryError(
            409,
            `Insufficient available stock for ${input.type.toLowerCase()} (shortfall: ${preview.shortfall})`,
            { shortfall: preview.shortfall },
          );
        }

        const batchMap = new Map(batches.map((b) => [b.id, b]));
        for (const alloc of preview.allocations) {
          const batch = batchMap.get(alloc.stockPurchaseId)!;
          await updateStockPurchaseBatch(
            batch.id,
            {
              quantityRemaining: roundQty(
                Math.max(
                  0,
                  toNumber(batch.quantityRemaining) - alloc.quantityAllocated,
                ),
              ),
            },
            tx,
          );

          await createStockMovementRecord(
            {
              ingredientId: ingredient.id,
              stockPurchaseId: batch.id,
              type: input.type,
              quantity: alloc.quantityAllocated,
              unitPriceAtTime: alloc.unitPrice,
              notes: input.notes,
            },
            tx,
          );

          affectedBatches.push({
            stockPurchaseId: batch.id,
            quantityChanged: -alloc.quantityAllocated,
            unitPrice: alloc.unitPrice,
          });
        }
      }
    } else {
      // direction === "INCREASE" (ADJUSTMENT only)
      if (input.stockPurchaseId) {
        const batch = await findStockPurchaseById(input.stockPurchaseId, tx);
        if (!batch) {
          throw new InventoryError(404, "Stock purchase batch not found");
        }
        if (batch.ingredientId !== ingredient.id) {
          throw new InventoryError(
            400,
            "Stock purchase batch does not belong to the specified ingredient",
          );
        }

        const unitPrice = roundUnitPrice(toNumber(batch.unitPrice));
        await updateStockPurchaseBatch(
          batch.id,
          {
            quantityRemaining: roundQty(
              toNumber(batch.quantityRemaining) + input.quantity,
            ),
          },
          tx,
        );

        await createStockMovementRecord(
          {
            ingredientId: ingredient.id,
            stockPurchaseId: batch.id,
            type: "ADJUSTMENT",
            quantity: input.quantity,
            unitPriceAtTime: unitPrice,
            notes: input.notes,
          },
          tx,
        );

        affectedBatches.push({
          stockPurchaseId: batch.id,
          quantityChanged: input.quantity,
          unitPrice,
        });
      } else {
        const unitPrice =
          input.unitPrice !== undefined && input.unitPrice !== null
            ? input.unitPrice
            : roundUnitPrice(toNumber(ingredient.currentUnitPrice));

        const createdBatch = await createStockPurchaseBatch(
          {
            ingredientId: ingredient.id,
            quantity: input.quantity,
            unitPrice,
            supplierName: input.supplierName ?? "Stocktake Adjustment",
            notes: input.notes,
            recordedById: input.recordedById ?? recordedById ?? null,
          },
          tx,
        );

        await createStockMovementRecord(
          {
            ingredientId: ingredient.id,
            stockPurchaseId: createdBatch.id,
            type: "ADJUSTMENT",
            quantity: input.quantity,
            unitPriceAtTime: unitPrice,
            notes: input.notes,
          },
          tx,
        );

        affectedBatches.push({
          stockPurchaseId: createdBatch.id,
          quantityChanged: input.quantity,
          unitPrice,
        });
      }
    }

    const synced = await syncIngredientTotalsFromBatches(ingredient.id, tx);

    return {
      ingredient: formatIngredientSummary(synced),
      type: input.type,
      direction: input.direction,
      quantity: input.quantity,
      affectedBatches,
    };
  }, TRANSACTION_OPTIONS);
};

export const listStockMovements = async (
  rawFilters: Record<string, unknown> = {},
) => {
  const filters = validateMovementFilters(rawFilters);
  const movements = await findStockMovements(filters);

  return movements.map((movement) => ({
    id: movement.id,
    ingredientId: movement.ingredientId,
    ingredient: movement.ingredient,
    stockPurchaseId: movement.stockPurchaseId,
    stockPurchase: movement.stockPurchase
      ? {
          id: movement.stockPurchase.id,
          purchaseDate: movement.stockPurchase.purchaseDate,
          unitPrice: roundUnitPrice(toNumber(movement.stockPurchase.unitPrice)),
          supplierName: movement.stockPurchase.supplierName,
        }
      : null,
    orderId: movement.orderId,
    order: movement.order,
    type: movement.type,
    quantity: roundQty(toNumber(movement.quantity)),
    unitPriceAtTime:
      movement.unitPriceAtTime !== null
        ? roundUnitPrice(toNumber(movement.unitPriceAtTime))
        : null,
    notes: movement.notes,
    createdAt: movement.createdAt,
  }));
};

// ---------------------------------------------------------------------------
// Product Recipe Configuration (Standard Products -> RecipeItem)
// ---------------------------------------------------------------------------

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

export const getProductRecipe = async (
  rawProductId: unknown,
): Promise<ProductRecipeResponse> => {
  const productId = parseNonEmptyString(rawProductId, "productId");

  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: {
      id: true,
      name: true,
      category: true,
      unit: true,
      isAvailable: true,
      estimatedCost: true,
      recipeItems: {
        include: { ingredient: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!product) {
    throw new InventoryError(404, "Product not found");
  }

  let rawUnitCost = 0;
  const items: ProductRecipeItemSummary[] = product.recipeItems.map((item) => {
    const qty = roundQty(toNumber(item.quantity));
    const currentUnitPrice = roundUnitPrice(
      toNumber(item.ingredient.currentUnitPrice),
    );
    const currentStock = roundQty(toNumber(item.ingredient.currentStock));
    const reservedStock = roundQty(toNumber(item.ingredient.reservedStock));
    const availableStock = roundQty(Math.max(0, currentStock - reservedStock));
    const estimatedLineCost = roundMoney(qty * currentUnitPrice);
    rawUnitCost += qty * currentUnitPrice;

    return {
      id: item.id,
      ingredientId: item.ingredientId,
      ingredientName: item.ingredient.name,
      unit: item.ingredient.unit,
      quantity: qty,
      notes: item.notes,
      availableStock,
      currentUnitPrice,
      estimatedLineCost,
    };
  });

  return {
    product: {
      id: product.id,
      name: product.name,
      category: product.category,
      unit: product.unit,
      isAvailable: product.isAvailable,
      estimatedCost: roundMoney(toNumber(product.estimatedCost)),
    },
    items,
    estimatedUnitIngredientCost: roundMoney(rawUnitCost),
  };
};

export const saveProductRecipe = async (
  rawProductId: unknown,
  rawInput: unknown,
): Promise<ProductRecipeResponse> => {
  const productId = parseNonEmptyString(rawProductId, "productId");

  if (!rawInput || typeof rawInput !== "object" || Array.isArray(rawInput)) {
    throw new InventoryError(400, "Request body must be a JSON object");
  }

  const record = rawInput as Record<string, unknown>;
  if (!Array.isArray(record.items)) {
    throw new InventoryError(400, "items must be an array");
  }

  const seenIngredients = new Set<string>();
  const parsedItems: Array<{
    ingredientId: string;
    quantity: number;
    notes: string | null;
  }> = [];

  for (let index = 0; index < record.items.length; index += 1) {
    const rawItem = record.items[index];
    if (!rawItem || typeof rawItem !== "object" || Array.isArray(rawItem)) {
      throw new InventoryError(400, `items[${index}] must be an object`);
    }

    const itemObj = rawItem as Record<string, unknown>;
    const ingredientId = parseNonEmptyString(
      itemObj.ingredientId,
      `items[${index}].ingredientId`,
    );

    if (seenIngredients.has(ingredientId)) {
      throw new InventoryError(400, "Duplicate ingredient in recipe");
    }
    seenIngredients.add(ingredientId);

    const qty = Number(itemObj.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new InventoryError(
        400,
        `items[${index}].quantity must be a positive number`,
      );
    }

    let notes: string | null = null;
    if (itemObj.notes !== undefined && itemObj.notes !== null) {
      if (typeof itemObj.notes !== "string") {
        throw new InventoryError(400, `items[${index}].notes must be a string`);
      }
      notes = itemObj.notes.trim() || null;
    }

    parsedItems.push({
      ingredientId,
      quantity: roundQty(qty),
      notes,
    });
  }

  await prisma.$transaction(async (tx) => {
    const product = await tx.product.findUnique({
      where: { id: productId },
      select: { id: true },
    });
    if (!product) {
      throw new InventoryError(404, "Product not found");
    }

    const ingredientIds = parsedItems.map((item) => item.ingredientId);
    const ingredients =
      ingredientIds.length > 0
        ? await findIngredientsByIds(ingredientIds, tx)
        : [];
    const ingredientMap = new Map(ingredients.map((item) => [item.id, item]));
    const missingIds = ingredientIds.filter((id) => !ingredientMap.has(id));

    if (missingIds.length > 0) {
      throw new InventoryError(
        404,
        `Ingredient(s) not found: ${missingIds.join(", ")}`,
        { missingIds },
      );
    }

    await tx.recipeItem.deleteMany({ where: { productId } });

    let rawUnitCost = 0;
    for (const item of parsedItems) {
      const ingredient = ingredientMap.get(item.ingredientId)!;
      rawUnitCost += item.quantity * toNumber(ingredient.currentUnitPrice);

      await tx.recipeItem.create({
        data: {
          productId,
          ingredientId: item.ingredientId,
          quantity: item.quantity,
          unit: ingredient.unit,
          notes: item.notes,
        },
      });
    }

    await tx.product.update({
      where: { id: productId },
      data: { estimatedCost: roundMoney(rawUnitCost) },
    });
  }, TRANSACTION_OPTIONS);

  return getProductRecipe(productId);
};

// ---------------------------------------------------------------------------
// Member 4 <-> Member 6 Transactional Integration Adapters
// ---------------------------------------------------------------------------

function extractOrderIngredientRequirements(order: {
  orderType: string;
  quotation: { ingredients: Array<{ ingredientId: string; quantity: unknown }> } | null;
  items: Array<{
    quantity: number;
    product: { recipeItems: Array<{ ingredientId: string; quantity: unknown }> } | null;
  }>;
}): Map<string, number> {
  const requirements = new Map<string, number>();

  if (
    order.orderType === "CUSTOM" &&
    order.quotation &&
    order.quotation.ingredients.length > 0
  ) {
    for (const qItem of order.quotation.ingredients) {
      const qty = roundQty(toNumber(qItem.quantity as Prisma.Decimal | number));
      if (qty > QUANTITY_EPSILON) {
        requirements.set(
          qItem.ingredientId,
          roundQty((requirements.get(qItem.ingredientId) ?? 0) + qty),
        );
      }
    }
    return requirements;
  }

  for (const orderItem of order.items) {
    const recipeItems = orderItem.product?.recipeItems ?? [];
    for (const recipeItem of recipeItems) {
      const qty = roundQty(
        toNumber(recipeItem.quantity as Prisma.Decimal | number) *
          orderItem.quantity,
      );
      if (qty > QUANTITY_EPSILON) {
        requirements.set(
          recipeItem.ingredientId,
          roundQty((requirements.get(recipeItem.ingredientId) ?? 0) + qty),
        );
      }
    }
  }

  return requirements;
}

/**
 * Transactional adapter for Member 4's order confirmation flow.
 * Reserves oldest-first FIFO batches inside the caller's Prisma transaction.
 */
export const reserveIngredientsInTx = async (
  tx: Prisma.TransactionClient,
  orderId: string,
): Promise<"reserved" | "insufficient" | "unavailable"> => {
  const order = await tx.order.findUnique({
    where: { id: orderId },
    include: {
      items: {
        include: {
          product: {
            include: { recipeItems: true },
          },
        },
      },
      quotation: {
        include: { ingredients: true },
      },
      ingredientUsages: {
        include: { batchReservations: true },
      },
    },
  });

  if (!order) {
    return "unavailable";
  }

  const alreadyReservedOrDeducted = order.ingredientUsages.some(
    (usage) =>
      usage.isDeducted ||
      usage.batchReservations.some(
        (res) => res.status === "RESERVED" || res.status === "DEDUCTED",
      ),
  );
  if (alreadyReservedOrDeducted) {
    return "reserved";
  }

  const requirements = extractOrderIngredientRequirements(order);
  if (requirements.size === 0) {
    return "reserved";
  }

  const ingredientIds = Array.from(requirements.keys());
  const ingredients = await findIngredientsByIds(ingredientIds, tx);
  const ingredientMap = new Map(ingredients.map((item) => [item.id, item]));
  if (ingredientIds.some((id) => !ingredientMap.has(id))) {
    return "unavailable";
  }

  const plannedAllocations = new Map<
    string,
    {
      requiredQuantity: number;
      batches: StockPurchaseWithIngredient[];
      preview: FifoPreviewResult;
    }
  >();

  for (const [ingredientId, requiredQuantity] of requirements.entries()) {
    const batches = await findFifoBatchesForIngredient(ingredientId, true, tx);
    const preview = previewFifoAllocation(batches, requiredQuantity);
    if (preview.shortfall > QUANTITY_EPSILON) {
      return "insufficient";
    }
    plannedAllocations.set(ingredientId, {
      requiredQuantity,
      batches,
      preview,
    });
  }

  let totalEstimatedCostRaw = 0;

  for (const [ingredientId, plan] of plannedAllocations.entries()) {
    const { requiredQuantity, batches, preview } = plan;
    const batchById = new Map(batches.map((b) => [b.id, b]));
    const rawTotalCost = preview.allocations.reduce(
      (sum, alloc) => sum + alloc.quantityAllocated * alloc.unitPrice,
      0,
    );
    totalEstimatedCostRaw += rawTotalCost;
    const avgUnitCost = roundUnitPrice(rawTotalCost / requiredQuantity);

    const hadExistingUsage = order.ingredientUsages.some(
      (existing) => existing.ingredientId === ingredientId,
    );

    const usage = await tx.orderIngredientUsage.upsert({
      where: {
        orderId_ingredientId: {
          orderId: order.id,
          ingredientId,
        },
      },
      update: {
        reservedQuantity: requiredQuantity,
        actualQuantity: null,
        unitCost: avgUnitCost,
        isDeducted: false,
      },
      create: {
        orderId: order.id,
        ingredientId,
        reservedQuantity: requiredQuantity,
        actualQuantity: null,
        unitCost: avgUnitCost,
        isDeducted: false,
      },
    });

    if (hadExistingUsage) {
      await tx.stockBatchReservation.deleteMany({
        where: {
          orderIngredientUsageId: usage.id,
          status: { in: ["RELEASED", "WASTED"] },
        },
      });
    }

    for (const alloc of preview.allocations) {
      const batch = batchById.get(alloc.stockPurchaseId)!;
      const newReserved = roundQty(
        toNumber(batch.quantityReserved) + alloc.quantityAllocated,
      );

      await updateStockPurchaseBatch(
        batch.id,
        { quantityReserved: newReserved },
        tx,
      );

      await Promise.all([
        tx.stockBatchReservation.create({
          data: {
            orderId: order.id,
            orderIngredientUsageId: usage.id,
            stockPurchaseId: batch.id,
            quantityReserved: alloc.quantityAllocated,
            unitCost: alloc.unitPrice,
            status: "RESERVED",
          },
        }),
        createStockMovementRecord(
          {
            ingredientId,
            stockPurchaseId: batch.id,
            orderId: order.id,
            type: "RESERVE",
            quantity: alloc.quantityAllocated,
            unitPriceAtTime: alloc.unitPrice,
            notes: `Reserved on confirmation for order ${order.orderNumber}`,
          },
          tx,
        ),
      ]);
    }

    await syncIngredientTotalsFromBatches(ingredientId, tx);
  }

  await tx.order.update({
    where: { id: order.id },
    data: {
      estimatedCost: roundMoney(totalEstimatedCostRaw),
      estimatedProfit: roundMoney(
        toNumber(order.totalAmount) - totalEstimatedCostRaw,
      ),
    },
  });

  return "reserved";
};

/**
 * Read-only transactional adapter verifying whether an order has satisfied
 * its FIFO reservations before entering preparation.
 */
export const verifyOrderReservationInTx = async (
  tx: Prisma.TransactionClient,
  orderId: string,
): Promise<"satisfied" | "unsatisfied" | "unavailable"> => {
  const order = await tx.order.findUnique({
    where: { id: orderId },
    include: {
      items: {
        include: {
          product: {
            include: { recipeItems: true },
          },
        },
      },
      quotation: {
        include: { ingredients: true },
      },
      ingredientUsages: {
        include: { batchReservations: true },
      },
    },
  });

  if (!order) {
    return "unavailable";
  }

  const requirements = extractOrderIngredientRequirements(order);
  if (requirements.size === 0) {
    return "satisfied";
  }

  const hasActiveOrDeducted = order.ingredientUsages.some(
    (usage) =>
      usage.isDeducted ||
      usage.batchReservations.some(
        (res) => res.status === "RESERVED" || res.status === "DEDUCTED",
      ),
  );

  return hasActiveOrDeducted ? "satisfied" : "unsatisfied";
};

/**
 * Transactional adapter finalizing reserved FIFO usage when an order reaches
 * READY_FOR_DELIVERY (or confirming it was already deducted).
 */
export const finalizeOrVerifyOrderUsageInTx = async (
  tx: Prisma.TransactionClient,
  orderId: string,
): Promise<"satisfied" | "unsatisfied" | "unavailable"> => {
  const order = await tx.order.findUnique({
    where: { id: orderId },
    include: {
      ingredientUsages: {
        include: {
          ingredient: true,
          batchReservations: {
            orderBy: { createdAt: "asc" },
          },
        },
      },
    },
  });

  if (!order) {
    return "unavailable";
  }

  const pendingUsages = order.ingredientUsages.filter(
    (usage) =>
      !usage.isDeducted &&
      usage.batchReservations.some((res) => res.status === "RESERVED"),
  );

  if (pendingUsages.length === 0) {
    return "satisfied";
  }

  let totalActualCostRaw = 0;

  for (const existingDeducted of order.ingredientUsages) {
    if (existingDeducted.isDeducted && existingDeducted.actualQuantity !== null) {
      totalActualCostRaw +=
        toNumber(existingDeducted.actualQuantity) *
        toNumber(existingDeducted.unitCost);
    }
  }

  for (const usage of pendingUsages) {
    const reservedQty = roundQty(toNumber(usage.reservedQuantity));
    let rawLineCost = 0;
    let totalDeductedForUsage = 0;

    for (const res of usage.batchReservations) {
      if (res.status !== "RESERVED") continue;
      const qty = roundQty(toNumber(res.quantityReserved));
      const unitCost = roundUnitPrice(toNumber(res.unitCost));

      const latestBatch = await tx.stockPurchase.findUniqueOrThrow({
        where: { id: res.stockPurchaseId },
      });

      await updateStockPurchaseBatch(
        latestBatch.id,
        {
          quantityRemaining: roundQty(
            Math.max(0, toNumber(latestBatch.quantityRemaining) - qty),
          ),
          quantityReserved: roundQty(
            Math.max(0, toNumber(latestBatch.quantityReserved) - qty),
          ),
        },
        tx,
      );

      await tx.stockBatchReservation.update({
        where: { id: res.id },
        data: {
          quantityUsed: qty,
          status: "DEDUCTED",
        },
      });

      if (qty > QUANTITY_EPSILON) {
        rawLineCost += qty * unitCost;
        totalDeductedForUsage = roundQty(totalDeductedForUsage + qty);

        await createStockMovementRecord(
          {
            ingredientId: usage.ingredientId,
            stockPurchaseId: res.stockPurchaseId,
            orderId: order.id,
            type: "DEDUCT_USAGE",
            quantity: qty,
            unitPriceAtTime: unitCost,
            notes: `Auto-deducted reserved usage on readiness for order ${order.orderNumber}`,
          },
          tx,
        );
      }
    }

    totalActualCostRaw += rawLineCost;
    const effectiveQty =
      totalDeductedForUsage > QUANTITY_EPSILON
        ? totalDeductedForUsage
        : reservedQty;
    const avgUnitCost =
      effectiveQty > QUANTITY_EPSILON
        ? roundUnitPrice(rawLineCost / effectiveQty)
        : roundUnitPrice(toNumber(usage.unitCost));

    await tx.orderIngredientUsage.update({
      where: { id: usage.id },
      data: {
        actualQuantity: effectiveQty,
        unitCost: avgUnitCost,
        isDeducted: true,
      },
    });

    await syncIngredientTotalsFromBatches(usage.ingredientId, tx);
  }

  const totalActualCost = roundMoney(totalActualCostRaw);
  const actualProfit = roundMoney(toNumber(order.totalAmount) - totalActualCost);

  await tx.order.update({
    where: { id: order.id },
    data: {
      actualCost: totalActualCost,
      actualProfit,
    },
  });

  return "satisfied";
};

/**
 * Transactional adapter releasing any active unused FIFO reservations back to
 * available stock when an order is cancelled. Replay-safe.
 */
export const releaseUnusedReservationInTx = async (
  tx: Prisma.TransactionClient,
  orderId: string,
): Promise<{
  outcome: "released" | "nothing-to-release" | "conflict" | "unavailable";
}> => {
  const order = await tx.order.findUnique({
    where: { id: orderId },
    select: { id: true, orderNumber: true },
  });

  if (!order) {
    return { outcome: "unavailable" };
  }

  const batchReservations = await findOrderBatchReservations(
    order.id,
    "RESERVED",
    tx,
  );
  const activeReservations = batchReservations.filter(
    (res) =>
      res.status === "RESERVED" && !res.orderIngredientUsage.isDeducted,
  );

  if (activeReservations.length === 0) {
    return { outcome: "nothing-to-release" };
  }

  const touchedUsageIds = new Set<string>();
  const touchedIngredientIds = new Set<string>();

  for (const res of activeReservations) {
    const resQty = roundQty(toNumber(res.quantityReserved));
    const unitCost = roundUnitPrice(toNumber(res.unitCost));
    const ingredientId = res.orderIngredientUsage.ingredientId;

    const latestBatch = await tx.stockPurchase.findUniqueOrThrow({
      where: { id: res.stockPurchaseId },
    });

    await updateStockPurchaseBatch(
      latestBatch.id,
      {
        quantityReserved: roundQty(
          Math.max(0, toNumber(latestBatch.quantityReserved) - resQty),
        ),
      },
      tx,
    );

    await tx.stockBatchReservation.update({
      where: { id: res.id },
      data: {
        quantityUsed: 0,
        status: "RELEASED",
      },
    });

    if (resQty > QUANTITY_EPSILON) {
      await createStockMovementRecord(
        {
          ingredientId,
          stockPurchaseId: res.stockPurchaseId,
          orderId: order.id,
          type: "RELEASE_RESERVATION",
          quantity: resQty,
          unitPriceAtTime: unitCost,
          notes: `Reservation released on cancelled order ${order.orderNumber}`,
        },
        tx,
      );
    }

    touchedUsageIds.add(res.orderIngredientUsageId);
    touchedIngredientIds.add(ingredientId);
  }

  for (const usageId of touchedUsageIds) {
    await tx.orderIngredientUsage.update({
      where: { id: usageId },
      data: {
        actualQuantity: 0,
        isDeducted: false,
      },
    });
  }

  for (const ingredientId of touchedIngredientIds) {
    await syncIngredientTotalsFromBatches(ingredientId, tx);
  }

  return { outcome: "released" };
};

export const createInventoryOrderAdapters = () => ({
  reserveIngredients: reserveIngredientsInTx,
  deductOnConfirm: deductIngredientsOnConfirmInTx,
  verifyReservation: verifyOrderReservationInTx,
  finalizeOrVerifyUsage: finalizeOrVerifyOrderUsageInTx,
  releaseUnusedReservation: releaseUnusedReservationInTx,
});

/**
 * Immediate FIFO deduction on order confirmation (Option A):
 * Checks oldest-first availability across all recipe/quotation ingredients,
 * deducts StockPurchase.quantityRemaining immediately, creates DEDUCTED batch
 * records + DEDUCT_USAGE audit movements, syncs ingredient totals, and updates
 * order actualCost / actualProfit inside the caller's transaction.
 */
export const deductIngredientsOnConfirmInTx = async (
  tx: Prisma.TransactionClient,
  orderId: string,
): Promise<"reserved" | "insufficient" | "unavailable"> => {
  const order = await tx.order.findUnique({
    where: { id: orderId },
    include: {
      items: {
        include: {
          product: {
            include: { recipeItems: true },
          },
        },
      },
      quotation: {
        include: { ingredients: true },
      },
      ingredientUsages: {
        include: { batchReservations: true },
      },
    },
  });

  if (!order) {
    return "unavailable";
  }

  const alreadyDeducted = order.ingredientUsages.some(
    (usage) =>
      usage.isDeducted ||
      usage.batchReservations.some((res) => res.status === "DEDUCTED"),
  );
  if (alreadyDeducted) {
    return "reserved";
  }

  const requirements = extractOrderIngredientRequirements(order);
  if (requirements.size === 0) {
    return "reserved";
  }

  const ingredientIds = Array.from(requirements.keys());
  const ingredients = await findIngredientsByIds(ingredientIds, tx);
  const ingredientMap = new Map(ingredients.map((item) => [item.id, item]));
  if (ingredientIds.some((id) => !ingredientMap.has(id))) {
    return "unavailable";
  }

  const plannedAllocations = new Map<
    string,
    {
      requiredQuantity: number;
      batches: StockPurchaseWithIngredient[];
      preview: FifoPreviewResult;
    }
  >();

  for (const [ingredientId, requiredQuantity] of requirements.entries()) {
    const batches = await findFifoBatchesForIngredient(ingredientId, true, tx);
    const preview = previewFifoAllocation(batches, requiredQuantity);
    if (preview.shortfall > QUANTITY_EPSILON) {
      return "insufficient";
    }
    plannedAllocations.set(ingredientId, {
      requiredQuantity,
      batches,
      preview,
    });
  }

  let totalActualCostRaw = 0;

  for (const [ingredientId, plan] of plannedAllocations.entries()) {
    const { requiredQuantity, batches, preview } = plan;
    const batchById = new Map(batches.map((b) => [b.id, b]));
    const rawTotalCost = preview.allocations.reduce(
      (sum, alloc) => sum + alloc.quantityAllocated * alloc.unitPrice,
      0,
    );
    totalActualCostRaw += rawTotalCost;
    const avgUnitCost = roundUnitPrice(rawTotalCost / requiredQuantity);

    const existingUsage = order.ingredientUsages.find(
      (u) => u.ingredientId === ingredientId,
    );

    const usage = await tx.orderIngredientUsage.upsert({
      where: {
        orderId_ingredientId: {
          orderId: order.id,
          ingredientId,
        },
      },
      update: {
        reservedQuantity: requiredQuantity,
        actualQuantity: requiredQuantity,
        unitCost: avgUnitCost,
        isDeducted: true,
      },
      create: {
        orderId: order.id,
        ingredientId,
        reservedQuantity: requiredQuantity,
        actualQuantity: requiredQuantity,
        unitCost: avgUnitCost,
        isDeducted: true,
      },
    });

    if (existingUsage) {
      for (const oldRes of existingUsage.batchReservations) {
        if (oldRes.status === "RESERVED") {
          const oldBatch = await tx.stockPurchase.findUnique({
            where: { id: oldRes.stockPurchaseId },
          });
          if (oldBatch) {
            await updateStockPurchaseBatch(
              oldBatch.id,
              {
                quantityReserved: roundQty(
                  Math.max(
                    0,
                    toNumber(oldBatch.quantityReserved) -
                      toNumber(oldRes.quantityReserved),
                  ),
                ),
              },
              tx,
            );
          }
        }
      }

      await tx.stockBatchReservation.deleteMany({
        where: { orderIngredientUsageId: usage.id },
      });
    }

    for (const alloc of preview.allocations) {
      const batch = batchById.get(alloc.stockPurchaseId)!;
      const newRemaining = roundQty(
        Math.max(0, toNumber(batch.quantityRemaining) - alloc.quantityAllocated),
      );

      await updateStockPurchaseBatch(
        batch.id,
        { quantityRemaining: newRemaining },
        tx,
      );

      await Promise.all([
        tx.stockBatchReservation.create({
          data: {
            orderId: order.id,
            orderIngredientUsageId: usage.id,
            stockPurchaseId: batch.id,
            quantityReserved: alloc.quantityAllocated,
            quantityUsed: alloc.quantityAllocated,
            unitCost: alloc.unitPrice,
            status: "DEDUCTED",
          },
        }),
        createStockMovementRecord(
          {
            ingredientId,
            stockPurchaseId: batch.id,
            orderId: order.id,
            type: "DEDUCT_USAGE",
            quantity: alloc.quantityAllocated,
            unitPriceAtTime: alloc.unitPrice,
            notes: `Auto-deducted on confirmation for order ${order.orderNumber}`,
          },
          tx,
        ),
      ]);
    }

    await syncIngredientTotalsFromBatches(ingredientId, tx);
  }

  const totalActualCost = roundMoney(totalActualCostRaw);
  const profit = roundMoney(toNumber(order.totalAmount) - totalActualCost);

  await tx.order.update({
    where: { id: order.id },
    data: {
      estimatedCost: totalActualCost,
      actualCost: totalActualCost,
      estimatedProfit: profit,
      actualProfit: profit,
    },
  });

  return "reserved";
};

// ---------------------------------------------------------------------------
// Order Ingredient Tracking Cards & Order Inventory Detail
// ---------------------------------------------------------------------------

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
  orderType: string;
  status: string;
  customerName: string;
  customerPhone: string | null;
  deliveryDate: Date | null;
  confirmedAt: Date | null;
  createdAt: Date;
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

export const listOrdersWithInventoryTracking = async (): Promise<
  OrderInventoryCard[]
> => {
  const orders = await prisma.order.findMany({
    where: {
      OR: [
        { status: { not: "PENDING_REVIEW" } },
        { ingredientUsages: { some: {} } },
      ],
    },
    orderBy: [{ confirmedAt: "desc" }, { createdAt: "desc" }],
    take: 50,
    include: {
      customer: {
        select: { name: true, phone: true },
      },
      items: {
        include: {
          product: {
            include: {
              recipeItems: {
                include: { ingredient: true },
              },
            },
          },
        },
      },
      quotation: {
        include: {
          ingredients: {
            include: { ingredient: true },
          },
        },
      },
      ingredientUsages: {
        include: {
          ingredient: true,
          batchReservations: true,
        },
      },
    },
  });

  return orders.map((order) => {
    const reqQtyMap = new Map<
      string,
      {
        ingredientId: string;
        ingredientName: string;
        unit: string;
        requiredQuantity: number;
        currentUnitPrice: number;
      }
    >();

    if (
      order.orderType === "CUSTOM" &&
      order.quotation &&
      order.quotation.ingredients.length > 0
    ) {
      for (const qItem of order.quotation.ingredients) {
        const qty = roundQty(toNumber(qItem.quantity));
        if (qty <= QUANTITY_EPSILON) continue;
        const existing = reqQtyMap.get(qItem.ingredientId);
        reqQtyMap.set(qItem.ingredientId, {
          ingredientId: qItem.ingredientId,
          ingredientName: qItem.ingredient.name,
          unit: qItem.ingredient.unit,
          requiredQuantity: roundQty((existing?.requiredQuantity ?? 0) + qty),
          currentUnitPrice: roundUnitPrice(
            toNumber(qItem.ingredient.currentUnitPrice),
          ),
        });
      }
    } else {
      for (const orderItem of order.items) {
        const recipeItems = orderItem.product?.recipeItems ?? [];
        for (const rItem of recipeItems) {
          const qty = roundQty(toNumber(rItem.quantity) * orderItem.quantity);
          if (qty <= QUANTITY_EPSILON) continue;
          const existing = reqQtyMap.get(rItem.ingredientId);
          reqQtyMap.set(rItem.ingredientId, {
            ingredientId: rItem.ingredientId,
            ingredientName: rItem.ingredient.name,
            unit: rItem.ingredient.unit,
            requiredQuantity: roundQty((existing?.requiredQuantity ?? 0) + qty),
            currentUnitPrice: roundUnitPrice(
              toNumber(rItem.ingredient.currentUnitPrice),
            ),
          });
        }
      }
    }

    const usageMap = new Map(
      order.ingredientUsages.map((usage) => [usage.ingredientId, usage]),
    );

    const allIngredientIds = new Set<string>([
      ...reqQtyMap.keys(),
      ...usageMap.keys(),
    ]);

    const ingredients: OrderInventoryCardIngredient[] = [];
    let hasDeducted = false;
    let hasReserved = false;

    for (const ingredientId of allIngredientIds) {
      const req = reqQtyMap.get(ingredientId);
      const usage = usageMap.get(ingredientId);

      const reservedQuantity = usage
        ? roundQty(toNumber(usage.reservedQuantity))
        : 0;
      const deductedQuantity =
        usage && usage.isDeducted
          ? roundQty(toNumber(usage.actualQuantity ?? usage.reservedQuantity))
          : 0;
      const requiredQuantity =
        req?.requiredQuantity ??
        (deductedQuantity > 0 ? deductedQuantity : reservedQuantity);
      const unitCost = usage
        ? roundUnitPrice(toNumber(usage.unitCost))
        : (req?.currentUnitPrice ?? 0);
      const effectiveQty =
        deductedQuantity > 0
          ? deductedQuantity
          : reservedQuantity > 0
            ? reservedQuantity
            : requiredQuantity;
      const lineCost = roundMoney(effectiveQty * unitCost);
      const batchCount = usage ? usage.batchReservations.length : 0;

      if (usage?.isDeducted) hasDeducted = true;
      else if (
        usage &&
        usage.batchReservations.some((b) => b.status === "RESERVED")
      ) {
        hasReserved = true;
      }

      ingredients.push({
        ingredientId,
        ingredientName:
          usage?.ingredient.name ?? req?.ingredientName ?? "Ingredient",
        unit: usage?.ingredient.unit ?? req?.unit ?? "",
        requiredQuantity,
        deductedQuantity,
        reservedQuantity,
        isDeducted: Boolean(usage?.isDeducted),
        unitCost,
        lineCost,
        batchCount,
      });
    }

    ingredients.sort((a, b) => a.ingredientName.localeCompare(b.ingredientName));

    const inventoryStatus: OrderInventoryCard["inventoryStatus"] = hasDeducted
      ? "DEDUCTED"
      : hasReserved
        ? "RESERVED"
        : "NOT_TRACKED";

    const totalIngredientCost = roundMoney(
      ingredients.reduce((sum, item) => sum + item.lineCost, 0),
    );

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      orderType: order.orderType,
      status: order.status,
      customerName: order.customer.name,
      customerPhone: order.customer.phone,
      deliveryDate: order.deliveryDate,
      confirmedAt: order.confirmedAt,
      createdAt: order.createdAt,
      totalAmount: roundMoney(toNumber(order.totalAmount)),
      estimatedCost: roundMoney(toNumber(order.estimatedCost)),
      actualCost:
        order.actualCost !== null
          ? roundMoney(toNumber(order.actualCost))
          : null,
      items: order.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        itemName: item.itemName,
        quantity: item.quantity,
        unitPrice: roundMoney(toNumber(item.unitPrice)),
        subtotal: roundMoney(toNumber(item.subtotal)),
      })),
      inventoryStatus,
      ingredients,
      totalIngredientCost,
    };
  });
};

export const getOrderInventoryDetail = async (rawOrderId: unknown) => {
  const orderId = parseNonEmptyString(rawOrderId, "orderId");

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      customer: {
        select: { id: true, name: true, email: true, phone: true },
      },
      items: {
        include: {
          product: {
            include: {
              recipeItems: {
                include: { ingredient: true },
              },
            },
          },
        },
      },
      quotation: {
        include: {
          ingredients: {
            include: { ingredient: true },
          },
        },
      },
      ingredientUsages: {
        include: {
          ingredient: true,
          batchReservations: {
            include: {
              stockPurchase: {
                select: {
                  id: true,
                  purchaseDate: true,
                  supplierName: true,
                },
              },
            },
            orderBy: { createdAt: "asc" },
          },
        },
      },
      stockMovements: {
        include: {
          ingredient: {
            select: { id: true, name: true, unit: true },
          },
          stockPurchase: {
            select: { id: true, purchaseDate: true, supplierName: true },
          },
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!order) {
    throw new InventoryError(404, "Order not found");
  }

  const reqMap = new Map<
    string,
    {
      ingredientId: string;
      ingredientName: string;
      unit: string;
      requiredQuantity: number;
      availableStock: number;
      currentUnitPrice: number;
    }
  >();

  if (
    order.orderType === "CUSTOM" &&
    order.quotation &&
    order.quotation.ingredients.length > 0
  ) {
    for (const qItem of order.quotation.ingredients) {
      const qty = roundQty(toNumber(qItem.quantity));
      if (qty <= QUANTITY_EPSILON) continue;
      const existing = reqMap.get(qItem.ingredientId);
      const currentStock = roundQty(toNumber(qItem.ingredient.currentStock));
      const reservedStock = roundQty(toNumber(qItem.ingredient.reservedStock));
      reqMap.set(qItem.ingredientId, {
        ingredientId: qItem.ingredientId,
        ingredientName: qItem.ingredient.name,
        unit: qItem.ingredient.unit,
        requiredQuantity: roundQty((existing?.requiredQuantity ?? 0) + qty),
        availableStock: roundQty(Math.max(0, currentStock - reservedStock)),
        currentUnitPrice: roundUnitPrice(
          toNumber(qItem.ingredient.currentUnitPrice),
        ),
      });
    }
  } else {
    for (const orderItem of order.items) {
      const recipeItems = orderItem.product?.recipeItems ?? [];
      for (const rItem of recipeItems) {
        const qty = roundQty(toNumber(rItem.quantity) * orderItem.quantity);
        if (qty <= QUANTITY_EPSILON) continue;
        const existing = reqMap.get(rItem.ingredientId);
        const currentStock = roundQty(toNumber(rItem.ingredient.currentStock));
        const reservedStock = roundQty(
          toNumber(rItem.ingredient.reservedStock),
        );
        reqMap.set(rItem.ingredientId, {
          ingredientId: rItem.ingredientId,
          ingredientName: rItem.ingredient.name,
          unit: rItem.ingredient.unit,
          requiredQuantity: roundQty((existing?.requiredQuantity ?? 0) + qty),
          availableStock: roundQty(Math.max(0, currentStock - reservedStock)),
          currentUnitPrice: roundUnitPrice(
            toNumber(rItem.ingredient.currentUnitPrice),
          ),
        });
      }
    }
  }

  const usages = order.ingredientUsages.map((usage) => {
    const reservedQty = roundQty(toNumber(usage.reservedQuantity));
    const actualQty =
      usage.actualQuantity !== null
        ? roundQty(toNumber(usage.actualQuantity))
        : null;
    const unitCost = roundUnitPrice(toNumber(usage.unitCost));
    const effectiveQty = actualQty ?? reservedQty;

    return {
      id: usage.id,
      ingredientId: usage.ingredientId,
      ingredientName: usage.ingredient.name,
      unit: usage.ingredient.unit,
      reservedQuantity: reservedQty,
      actualQuantity: actualQty,
      isDeducted: usage.isDeducted,
      unitCost,
      lineCost: roundMoney(effectiveQty * unitCost),
      batchReservations: usage.batchReservations.map((res) => {
        const resQty = roundQty(toNumber(res.quantityReserved));
        const usedQty =
          res.quantityUsed !== null ? roundQty(toNumber(res.quantityUsed)) : null;
        const batchUnitCost = roundUnitPrice(toNumber(res.unitCost));
        return {
          id: res.id,
          stockPurchaseId: res.stockPurchaseId,
          purchaseDate: res.stockPurchase.purchaseDate,
          supplierName: res.stockPurchase.supplierName,
          quantityReserved: resQty,
          quantityUsed: usedQty,
          unitCost: batchUnitCost,
          lineCost: roundMoney((usedQty ?? resQty) * batchUnitCost),
          status: res.status,
        };
      }),
    };
  });

  return {
    order: {
      id: order.id,
      orderNumber: order.orderNumber,
      orderType: order.orderType,
      status: order.status,
      customer: {
        name: order.customer.name,
        email: order.customer.email,
        phone: order.customer.phone,
      },
      deliveryMethod: order.deliveryMethod,
      deliveryDate: order.deliveryDate,
      deliveryAddress: order.deliveryAddress,
      totalAmount: roundMoney(toNumber(order.totalAmount)),
      estimatedCost: roundMoney(toNumber(order.estimatedCost)),
      actualCost:
        order.actualCost !== null
          ? roundMoney(toNumber(order.actualCost))
          : null,
      estimatedProfit: roundMoney(toNumber(order.estimatedProfit)),
      actualProfit:
        order.actualProfit !== null
          ? roundMoney(toNumber(order.actualProfit))
          : null,
      confirmedAt: order.confirmedAt,
      createdAt: order.createdAt,
    },
    items: order.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      itemName: item.itemName,
      quantity: item.quantity,
      unitPrice: roundMoney(toNumber(item.unitPrice)),
      subtotal: roundMoney(toNumber(item.subtotal)),
    })),
    requiredIngredients: Array.from(reqMap.values()),
    usages,
    movements: order.stockMovements.map((move) => ({
      id: move.id,
      type: move.type,
      ingredientId: move.ingredientId,
      ingredientName: move.ingredient.name,
      unit: move.ingredient.unit,
      quantity: roundQty(toNumber(move.quantity)),
      unitPriceAtTime:
        move.unitPriceAtTime !== null
          ? roundUnitPrice(toNumber(move.unitPriceAtTime))
          : null,
      stockPurchaseId: move.stockPurchaseId,
      purchaseDate: move.stockPurchase?.purchaseDate ?? null,
      notes: move.notes,
      createdAt: move.createdAt,
    })),
  };
};
