import "../src/config/env.js";
import assert from "node:assert/strict";
import test, { after } from "node:test";
import { Prisma } from "@prisma/client";
import prisma from "../src/config/database.js";
import {
  InventoryError,
  formatIngredientSummary,
  validateCreateIngredientInput,
} from "../src/models/ingredient.model.js";
import {
  type StockPurchaseWithIngredient,
  formatStockBatchSummary,
  validateCancelOrderStockInput,
  validateCheckAvailabilityInput,
  validateCreateStockPurchaseInput,
  validateManualStockAdjustmentInput,
} from "../src/models/stockPurchase.model.js";
import {
  adjustStockForCancelledOrder,
  checkStockAvailability,
  createIngredient,
  createInventoryOrderAdapters,
  deductActualUsageForOrder,
  getIngredientBatches,
  getIngredientById,
  getLowStockAlerts,
  getOrderInventoryDetail,
  getOrderReservations,
  getProductRecipe,
  listIngredients,
  listOrdersWithInventoryTracking,
  listStockMovements,
  previewFifoAllocation,
  recordManualStockAdjustment,
  recordStockPurchase,
  reserveStockForOrder,
  saveProductRecipe,
} from "../src/services/inventory.service.js";
import { cancelOrder } from "../src/services/orderCancellation.service.js";
import { advanceOrder } from "../src/services/orderLifecycle.service.js";
import { OrderReviewError, reviewStandardOrder } from "../src/services/orderReview.service.js";

const makeMockBatch = (
  overrides: Partial<StockPurchaseWithIngredient> = {},
): StockPurchaseWithIngredient => ({
  id: "batch_1",
  ingredientId: "ing_1",
  quantity: new Prisma.Decimal("1000"),
  quantityRemaining: new Prisma.Decimal("1000"),
  quantityReserved: new Prisma.Decimal("0"),
  unitPrice: new Prisma.Decimal("0.30"),
  totalCost: new Prisma.Decimal("300"),
  supplierName: "Test Supplier",
  purchaseDate: new Date("2026-02-01T00:00:00.000Z"),
  notes: null,
  recordedById: null,
  createdAt: new Date("2026-02-01T00:00:00.000Z"),
  ingredient: { name: "Cake Flour", unit: "g" },
  ...overrides,
});

// ---------------------------------------------------------------------------
// Unit Tests (offline, zero DB dependency)
// ---------------------------------------------------------------------------

test("previewFifoAllocation allocates oldest batches first and calculates exact FIFO cost", () => {
  const batch1 = makeMockBatch({
    id: "batch_oldest",
    quantity: new Prisma.Decimal("1000"),
    quantityRemaining: new Prisma.Decimal("1000"),
    quantityReserved: new Prisma.Decimal("0"),
    unitPrice: new Prisma.Decimal("0.30"),
    purchaseDate: new Date("2026-02-01T00:00:00.000Z"),
  });

  const batch2 = makeMockBatch({
    id: "batch_newer",
    quantity: new Prisma.Decimal("1000"),
    quantityRemaining: new Prisma.Decimal("1000"),
    quantityReserved: new Prisma.Decimal("0"),
    unitPrice: new Prisma.Decimal("0.40"),
    purchaseDate: new Date("2026-02-10T00:00:00.000Z"),
  });

  const result = previewFifoAllocation([batch1, batch2], 1200);

  assert.equal(result.shortfall, 0);
  assert.equal(result.totalAllocated, 1200);
  assert.equal(result.estimatedFifoCost, 380); // (1000 * 0.30) + (200 * 0.40)
  assert.equal(result.allocations.length, 2);
  assert.deepEqual(
    result.allocations.map((a) => ({
      stockPurchaseId: a.stockPurchaseId,
      quantityAllocated: a.quantityAllocated,
      unitPrice: a.unitPrice,
      lineCost: a.lineCost,
    })),
    [
      {
        stockPurchaseId: "batch_oldest",
        quantityAllocated: 1000,
        unitPrice: 0.3,
        lineCost: 300,
      },
      {
        stockPurchaseId: "batch_newer",
        quantityAllocated: 200,
        unitPrice: 0.4,
        lineCost: 80,
      },
    ],
  );
});

test("previewFifoAllocation respects reserved stock and reports exact shortfall", () => {
  const batch1 = makeMockBatch({
    id: "batch_1",
    quantityRemaining: new Prisma.Decimal("500"),
    quantityReserved: new Prisma.Decimal("350"),
    unitPrice: new Prisma.Decimal("0.50"),
  });
  const batch2 = makeMockBatch({
    id: "batch_2",
    quantityRemaining: new Prisma.Decimal("200"),
    quantityReserved: new Prisma.Decimal("50"),
    unitPrice: new Prisma.Decimal("0.60"),
  });

  // Available = (500 - 350) + (200 - 50) = 150 + 150 = 300
  const result = previewFifoAllocation([batch1, batch2], 420);

  assert.equal(result.totalAllocated, 300);
  assert.equal(result.shortfall, 120);
  assert.equal(result.estimatedFifoCost, 165); // (150 * 0.50) + (150 * 0.60)
  assert.equal(result.allocations.length, 2);
});

test("inventory validators enforce constraints and merge duplicate check items", () => {
  const ingInput = validateCreateIngredientInput({
    name: "  Unsalted Butter ",
    unit: " g ",
    reorderLevel: "250",
    preferredSupplier: " Anchor Dairy ",
  });
  assert.deepEqual(ingInput, {
    name: "Unsalted Butter",
    unit: "g",
    reorderLevel: 250,
    preferredSupplier: "Anchor Dairy",
  });

  assert.throws(
    () => validateCreateIngredientInput({ name: "   ", unit: "g" }),
    (err: unknown) => err instanceof InventoryError && err.statusCode === 400,
  );

  const purchase = validateCreateStockPurchaseInput({
    ingredientId: "ing_1",
    quantity: 500,
    unitPrice: 1.25,
    supplierName: "  Supplier A ",
  });
  assert.equal(purchase.quantity, 500);
  assert.equal(purchase.unitPrice, 1.25);
  assert.equal(purchase.supplierName, "Supplier A");

  assert.throws(
    () =>
      validateCreateStockPurchaseInput({
        ingredientId: "ing_1",
        quantity: 0,
        unitPrice: 10,
      }),
    (err: unknown) => err instanceof InventoryError && err.statusCode === 400,
  );

  const availability = validateCheckAvailabilityInput({
    items: [
      { ingredientId: "ing_1", quantity: 100 },
      { ingredientId: "ing_1", quantity: 150 },
    ],
  });
  assert.deepEqual(availability.items, [{ ingredientId: "ing_1", quantity: 250 }]);

  assert.throws(
    () =>
      validateManualStockAdjustmentInput({
        ingredientId: "ing_1",
        type: "WASTAGE",
        direction: "INCREASE",
        quantity: 50,
        notes: "Invalid increase wastage",
      }),
    (err: unknown) => err instanceof InventoryError && err.statusCode === 400,
  );

  assert.throws(
    () =>
      validateCancelOrderStockInput({
        orderId: "ord_1",
        mode: "PARTIAL_WASTE",
        wastedItems: [],
      }),
    (err: unknown) => err instanceof InventoryError && err.statusCode === 400,
  );
});

test("formatIngredientSummary and formatStockBatchSummary compute statuses accurately", () => {
  const now = new Date();
  const baseIngredient = {
    id: "ing_1",
    name: "Sugar",
    unit: "g",
    currentStock: new Prisma.Decimal("400"),
    reservedStock: new Prisma.Decimal("150"),
    reorderLevel: new Prisma.Decimal("300"),
    currentUnitPrice: new Prisma.Decimal("0.45"),
    preferredSupplier: "Supplier X",
    alternativeSupplier: null,
    notes: null,
    createdAt: now,
    updatedAt: now,
    _count: { stockPurchases: 2 },
  };

  const lowStock = formatIngredientSummary(baseIngredient);
  assert.equal(lowStock.availableStock, 250);
  assert.equal(lowStock.isLowStock, true);
  assert.equal(lowStock.alertLevel, "LOW_STOCK");
  assert.equal(lowStock.shortfall, 50);
  assert.equal(lowStock.activeBatchCount, 2);

  const outOfStock = formatIngredientSummary({
    ...baseIngredient,
    currentStock: new Prisma.Decimal("100"),
    reservedStock: new Prisma.Decimal("100"),
  });
  assert.equal(outOfStock.availableStock, 0);
  assert.equal(outOfStock.alertLevel, "OUT_OF_STOCK");

  const activeBatch = formatStockBatchSummary(
    makeMockBatch({
      quantityRemaining: new Prisma.Decimal("500"),
      quantityReserved: new Prisma.Decimal("200"),
    }),
  );
  assert.equal(activeBatch.status, "ACTIVE");
  assert.equal(activeBatch.quantityAvailable, 300);

  const fullyReservedBatch = formatStockBatchSummary(
    makeMockBatch({
      quantityRemaining: new Prisma.Decimal("500"),
      quantityReserved: new Prisma.Decimal("500"),
    }),
  );
  assert.equal(fullyReservedBatch.status, "FULLY_RESERVED");
  assert.equal(fullyReservedBatch.quantityAvailable, 0);

  const depletedBatch = formatStockBatchSummary(
    makeMockBatch({
      quantityRemaining: new Prisma.Decimal("0"),
      quantityReserved: new Prisma.Decimal("0"),
    }),
  );
  assert.equal(depletedBatch.status, "DEPLETED");
});

// ---------------------------------------------------------------------------
// Live Supabase End-to-End Integration Test
// ---------------------------------------------------------------------------

test("end-to-end FIFO inventory lifecycle against Supabase", async (t) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    t.skip("Database not reachable in current environment");
    return;
  }

  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const createdIngredientIds: string[] = [];
  const createdOrderIds: string[] = [];
  const createdProductIds: string[] = [];
  const createdUserIds: string[] = [];

  try {
    const testUser = await prisma.user.create({
      data: {
        name: `Inventory Test Customer ${suffix}`,
        email: `inv-test-${suffix}@example.com`,
        role: "CUSTOMER",
      },
    });
    createdUserIds.push(testUser.id);

    // 1. Create ingredient & verify case-insensitive duplicate protection
    const flour = await createIngredient({
      name: `Test Cake Flour ${suffix}`,
      unit: "g",
      reorderLevel: 500,
      preferredSupplier: "Lanka Flour Mills",
      alternativeSupplier: "City Wholesale",
    });
    createdIngredientIds.push(flour.id);

    await assert.rejects(
      () =>
        createIngredient({
          name: `test cake flour ${suffix}`,
          unit: "g",
        }),
      (err: unknown) => err instanceof InventoryError && err.statusCode === 409,
    );

    // 2. Record newer batch first, then back-dated older batch
    const batch2Res = await recordStockPurchase({
      ingredientId: flour.id,
      quantity: 1000,
      unitPrice: 0.4,
      purchaseDate: "2026-02-10T09:00:00.000Z",
      supplierName: "City Wholesale",
    });
    const batch1Res = await recordStockPurchase({
      ingredientId: flour.id,
      quantity: 1000,
      unitPrice: 0.3,
      purchaseDate: "2026-02-01T09:00:00.000Z",
      supplierName: "Lanka Flour Mills",
    });

    assert.equal(batch1Res.ingredient.currentStock, 2000);
    assert.equal(batch1Res.ingredient.availableStock, 2000);
    // Newer batch price (0.40) must remain currentUnitPrice even after back-dated Batch 1 entry
    assert.equal(batch1Res.ingredient.currentUnitPrice, 0.4);

    const fifoBatches = await getIngredientBatches(flour.id);
    assert.equal(fifoBatches.batches.length, 2);
    assert.equal(fifoBatches.batches[0].id, batch1Res.batch.id);
    assert.equal(fifoBatches.batches[1].id, batch2Res.batch.id);

    // 3. Availability & FIFO cost preview for 1200g
    const availability = await checkStockAvailability({
      items: [{ ingredientId: flour.id, quantity: 1200 }],
    });
    assert.equal(availability.isAllSufficient, true);
    assert.equal(availability.totalEstimatedFifoCost, 380);

    // 4. Unconfirmed CUSTOM quotation order must NOT reserve stock
    const quotedCustomOrder = await prisma.order.create({
      data: {
        orderNumber: `ORD-Q-${suffix}`,
        customerId: testUser.id,
        orderType: "CUSTOM",
        status: "QUOTED",
      },
    });
    createdOrderIds.push(quotedCustomOrder.id);

    await assert.rejects(
      () =>
        reserveStockForOrder({
          orderId: quotedCustomOrder.id,
          items: [{ ingredientId: flour.id, quantity: 200 }],
        }),
      (err: unknown) => err instanceof InventoryError && err.statusCode === 409,
    );

    // 5. Confirm Order A & reserve 1200g via FIFO
    const orderA = await prisma.order.create({
      data: {
        orderNumber: `ORD-A-${suffix}`,
        customerId: testUser.id,
        orderType: "STANDARD",
        status: "CONFIRMED",
      },
    });
    createdOrderIds.push(orderA.id);

    const reserveA = await reserveStockForOrder({
      orderId: orderA.id,
      items: [{ ingredientId: flour.id, quantity: 1200 }],
    });
    assert.equal(reserveA.totalEstimatedFifoCost, 380);
    assert.equal(reserveA.affectedIngredients[0].reservedStock, 1200);
    assert.equal(reserveA.affectedIngredients[0].availableStock, 800);

    const orderAReservations = await getOrderReservations(orderA.id);
    assert.equal(orderAReservations.usages.length, 1);
    assert.equal(orderAReservations.usages[0].batchReservations.length, 2);
    assert.equal(
      orderAReservations.usages[0].batchReservations[0].quantityReserved,
      1000,
    );
    assert.equal(
      orderAReservations.usages[0].batchReservations[1].quantityReserved,
      200,
    );

    // Double reservation must fail with 409
    await assert.rejects(
      () =>
        reserveStockForOrder({
          orderId: orderA.id,
          items: [{ ingredientId: flour.id, quantity: 100 }],
        }),
      (err: unknown) => err instanceof InventoryError && err.statusCode === 409,
    );

    // 6. Deduct actual usage < reserved (1100g used vs 1200g reserved)
    const deductA = await deductActualUsageForOrder({
      orderId: orderA.id,
      items: [{ ingredientId: flour.id, actualQuantity: 1100 }],
    });
    assert.equal(deductA.totalActualIngredientCost, 340); // (1000*0.30) + (100*0.40)
    assert.equal(deductA.deductedItems[0].variance, -100);

    const batchesAfterA = await getIngredientBatches(flour.id, true);
    const b1AfterA = batchesAfterA.batches.find((b) => b.id === batch1Res.batch.id)!;
    const b2AfterA = batchesAfterA.batches.find((b) => b.id === batch2Res.batch.id)!;
    assert.equal(b1AfterA.status, "DEPLETED");
    assert.equal(b1AfterA.quantityRemaining, 0);
    assert.equal(b1AfterA.quantityReserved, 0);
    assert.equal(b2AfterA.quantityRemaining, 900);
    assert.equal(b2AfterA.quantityReserved, 0);

    // Second deduction must fail with 409
    await assert.rejects(
      () =>
        deductActualUsageForOrder({
          orderId: orderA.id,
          items: [{ ingredientId: flour.id, actualQuantity: 100 }],
        }),
      (err: unknown) => err instanceof InventoryError && err.statusCode === 409,
    );

    // 7. Order B: actual > reserved (300g reserved, 450g used) -> triggers LOW_STOCK alert
    const orderB = await prisma.order.create({
      data: {
        orderNumber: `ORD-B-${suffix}`,
        customerId: testUser.id,
        orderType: "STANDARD",
        status: "CONFIRMED",
      },
    });
    createdOrderIds.push(orderB.id);

    await reserveStockForOrder({
      orderId: orderB.id,
      items: [{ ingredientId: flour.id, quantity: 300 }],
    });

    const deductB = await deductActualUsageForOrder({
      orderId: orderB.id,
      items: [{ ingredientId: flour.id, actualQuantity: 450 }],
    });
    assert.equal(deductB.totalActualIngredientCost, 180); // 450 * 0.40
    assert.equal(deductB.deductedItems[0].variance, 150);
    assert.equal(deductB.lowStockAlertsTriggered.length, 1);
    assert.equal(deductB.lowStockAlertsTriggered[0].availableStock, 450);

    const alerts = await getLowStockAlerts();
    const flourAlert = alerts.alerts.find((a) => a.ingredientId === flour.id);
    assert.ok(flourAlert, "Expected test flour to appear in low-stock alerts");
    assert.equal(flourAlert.alertLevel, "LOW_STOCK");
    assert.equal(flourAlert.shortfall, 50); // reorderLevel 500 - available 450

    // 8. Order C: cancellation RELEASE_ALL returns reserved stock
    const orderC = await prisma.order.create({
      data: {
        orderNumber: `ORD-C-${suffix}`,
        customerId: testUser.id,
        orderType: "STANDARD",
        status: "CONFIRMED",
      },
    });
    createdOrderIds.push(orderC.id);

    await reserveStockForOrder({
      orderId: orderC.id,
      items: [{ ingredientId: flour.id, quantity: 200 }],
    });

    const cancelC = await adjustStockForCancelledOrder({
      orderId: orderC.id,
      mode: "RELEASE_ALL",
    });
    assert.equal(cancelC.alreadyReleased, false);
    assert.equal(cancelC.totalWastedCost, 0);
    assert.equal(cancelC.affectedIngredients[0].reservedStock, 0);
    assert.equal(cancelC.affectedIngredients[0].availableStock, 450);

    // 9. Order D: cancellation PARTIAL_WASTE wastes 50g and releases 150g
    const orderD = await prisma.order.create({
      data: {
        orderNumber: `ORD-D-${suffix}`,
        customerId: testUser.id,
        orderType: "STANDARD",
        status: "CONFIRMED",
      },
    });
    createdOrderIds.push(orderD.id);

    await reserveStockForOrder({
      orderId: orderD.id,
      items: [{ ingredientId: flour.id, quantity: 200 }],
    });

    const cancelD = await adjustStockForCancelledOrder({
      orderId: orderD.id,
      mode: "PARTIAL_WASTE",
      wastedItems: [{ ingredientId: flour.id, wastedQuantity: 50 }],
    });
    assert.equal(cancelD.totalWastedCost, 20); // 50 * 0.40
    assert.equal(cancelD.affectedIngredients[0].reservedStock, 0);
    assert.equal(cancelD.affectedIngredients[0].availableStock, 400);

    // 10. Manual wastage & stocktake adjustment + audit log verification
    const wastageAdj = await recordManualStockAdjustment({
      ingredientId: flour.id,
      type: "WASTAGE",
      direction: "DECREASE",
      quantity: 50,
      notes: "Humidity clumping discard",
    });
    assert.equal(wastageAdj.ingredient.currentStock, 350);

    const increaseAdj = await recordManualStockAdjustment({
      ingredientId: flour.id,
      type: "ADJUSTMENT",
      direction: "INCREASE",
      quantity: 100,
      notes: "Unrecorded kitchen jar found during stocktake",
    });
    assert.equal(increaseAdj.ingredient.currentStock, 450);

    const details = await getIngredientById(flour.id, true);
    assert.equal(details.currentStock, 450);

    const movements = await listStockMovements({
      ingredientId: flour.id,
      limit: 100,
    });
    const movementTypes = new Set(movements.map((m) => m.type));
    assert.ok(movementTypes.has("PURCHASE"));
    assert.ok(movementTypes.has("RESERVE"));
    assert.ok(movementTypes.has("DEDUCT_USAGE"));
    assert.ok(movementTypes.has("RELEASE_RESERVATION"));
    assert.ok(movementTypes.has("WASTAGE"));
    assert.ok(movementTypes.has("ADJUSTMENT"));

    // 11. Product recipe configuration + Member 4/6 transactional adapters
    const testProduct = await prisma.product.create({
      data: {
        name: `Test Sponge Cake ${suffix}`,
        slug: `test-sponge-cake-${suffix}`,
        category: "Cakes",
        unit: "cake",
        sellingPrice: 2500,
        estimatedCost: 0,
        isAvailable: true,
      },
    });
    createdProductIds.push(testProduct.id);

    const savedRecipe = await saveProductRecipe(testProduct.id, {
      items: [
        {
          ingredientId: flour.id,
          quantity: 100,
          notes: "100g flour per cake",
        },
      ],
    });
    assert.equal(savedRecipe.items.length, 1);
    assert.equal(savedRecipe.estimatedUnitIngredientCost, 40); // 100g * 0.40

    const loadedRecipe = await getProductRecipe(testProduct.id);
    assert.equal(loadedRecipe.product.estimatedCost, 40);

    const recipeAvail = await checkStockAvailability({
      productId: testProduct.id,
      productQuantity: 2,
    });
    assert.equal(recipeAvail.isAllSufficient, true);
    assert.equal(recipeAvail.items[0].requiredQuantity, 200);

    const adapters = createInventoryOrderAdapters();
    const liveDb: Pick<typeof prisma, "$transaction"> = {
      $transaction: ((
        arg: Parameters<typeof prisma.$transaction>[0],
        options?: Parameters<typeof prisma.$transaction>[1],
      ) =>
        prisma.$transaction(arg as never, {
          ...(typeof options === "object" && options !== null ? options : {}),
          maxWait: 15_000,
          timeout: 30_000,
        })) as typeof prisma.$transaction,
    };

    // Insufficient stock during confirmation must fail with 409 and leave order PENDING_REVIEW
    const orderTooBig = await prisma.order.create({
      data: {
        orderNumber: `ORD-BIG-${suffix}`,
        customerId: testUser.id,
        orderType: "STANDARD",
        status: "PENDING_REVIEW",
        totalAmount: 25000,
        items: {
          create: {
            productId: testProduct.id,
            itemName: testProduct.name,
            quantity: 10, // requires 1000g, only 450g available
            unitPrice: 2500,
            subtotal: 25000,
          },
        },
      },
    });
    createdOrderIds.push(orderTooBig.id);

    await assert.rejects(
      () =>
        reviewStandardOrder(
          orderTooBig.id,
          { action: "confirm", expectedStatus: "PENDING_REVIEW" },
          testUser.id,
          {
            confirmation: {
              paymentWorkflow: "payment-first",
              checkDeliveryDate: async () => "eligible",
              checkPayment: async () => "eligible",
              reserveIngredients: adapters.reserveIngredients,
            },
          },
          liveDb,
        ),
      (err: unknown) => err instanceof OrderReviewError && err.status === 409,
    );

    // Order E: Confirm -> Advance to IN_PREPARATION -> Advance to READY_FOR_DELIVERY
    const orderE = await prisma.order.create({
      data: {
        orderNumber: `ORD-E-${suffix}`,
        customerId: testUser.id,
        orderType: "STANDARD",
        status: "PENDING_REVIEW",
        deliveryMethod: "PICKUP",
        totalAmount: 5000,
        items: {
          create: {
            productId: testProduct.id,
            itemName: testProduct.name,
            quantity: 2, // requires 200g
            unitPrice: 2500,
            subtotal: 5000,
          },
        },
      },
    });
    createdOrderIds.push(orderE.id);

    const confirmedE = await reviewStandardOrder(
      orderE.id,
      { action: "confirm", expectedStatus: "PENDING_REVIEW" },
      testUser.id,
      {
        confirmation: {
          paymentWorkflow: "payment-first",
          checkDeliveryDate: async () => "eligible",
          checkPayment: async () => "eligible",
          reserveIngredients: adapters.reserveIngredients,
        },
      },
      liveDb,
    );
    assert.equal(confirmedE.status, "CONFIRMED");

    const afterConfirmFlour = await getIngredientById(flour.id);
    assert.equal(afterConfirmFlour.reservedStock, 200);
    assert.equal(afterConfirmFlour.availableStock, 250);

    await advanceOrder(
      orderE.id,
      {
        action: "advance",
        expectedStatus: "CONFIRMED",
        targetStatus: "IN_PREPARATION",
      },
      testUser.id,
      { verifyReservation: adapters.verifyReservation },
      liveDb,
    );

    await advanceOrder(
      orderE.id,
      {
        action: "advance",
        expectedStatus: "IN_PREPARATION",
        targetStatus: "READY_FOR_DELIVERY",
      },
      testUser.id,
      {
        readiness: { preparedAt: "on-readiness", usage: "required" },
        finalizeOrVerifyUsage: adapters.finalizeOrVerifyUsage,
      },
      liveDb,
    );

    const afterReadyFlour = await getIngredientById(flour.id);
    assert.equal(afterReadyFlour.reservedStock, 0);
    assert.equal(afterReadyFlour.currentStock, 250);

    // Order F: Confirm -> Cancel releases reserved stock automatically
    const orderF = await prisma.order.create({
      data: {
        orderNumber: `ORD-F-${suffix}`,
        customerId: testUser.id,
        orderType: "STANDARD",
        status: "PENDING_REVIEW",
        totalAmount: 2500,
        items: {
          create: {
            productId: testProduct.id,
            itemName: testProduct.name,
            quantity: 1, // requires 100g
            unitPrice: 2500,
            subtotal: 2500,
          },
        },
      },
    });
    createdOrderIds.push(orderF.id);

    await reviewStandardOrder(
      orderF.id,
      { action: "confirm", expectedStatus: "PENDING_REVIEW" },
      testUser.id,
      {
        confirmation: {
          paymentWorkflow: "payment-first",
          checkDeliveryDate: async () => "eligible",
          checkPayment: async () => "eligible",
          reserveIngredients: adapters.reserveIngredients,
        },
      },
      liveDb,
    );
    assert.equal((await getIngredientById(flour.id)).availableStock, 150);

    const cancelledF = await cancelOrder(
      orderF.id,
      {
        action: "cancel",
        expectedStatus: "CONFIRMED",
        reason: "Customer cancelled",
      },
      testUser.id,
      {
        policy: { STANDARD: ["CONFIRMED"] },
        assessRefund: async () => "not-required",
        releaseUnusedReservation: adapters.releaseUnusedReservation,
      },
      liveDb,
    );
    assert.equal(cancelledF.status, "CANCELLED");
    assert.equal((await getIngredientById(flour.id)).reservedStock, 0);
    assert.equal((await getIngredientById(flour.id)).availableStock, 250);

    // 12. Order G: Option A immediate FIFO deduction on order confirmation + Order Tracking cards & detail
    const orderG = await prisma.order.create({
      data: {
        orderNumber: `ORD-G-${suffix}`,
        customerId: testUser.id,
        orderType: "STANDARD",
        status: "PENDING_REVIEW",
        totalAmount: 2500,
        items: {
          create: {
            productId: testProduct.id,
            itemName: testProduct.name,
            quantity: 1, // requires 100g flour @ 0.40 = 40 LKR
            unitPrice: 2500,
            subtotal: 2500,
          },
        },
      },
    });
    createdOrderIds.push(orderG.id);

    const confirmedG = await reviewStandardOrder(
      orderG.id,
      { action: "confirm", expectedStatus: "PENDING_REVIEW" },
      testUser.id,
      {
        confirmation: {
          paymentWorkflow: "owner-confirmation-first",
          checkDeliveryDate: async () => "eligible",
          reserveIngredients: adapters.deductOnConfirm,
        },
      },
      liveDb,
    );
    assert.equal(confirmedG.status, "CONFIRMED");

    const afterImmediateFlour = await getIngredientById(flour.id);
    assert.equal(afterImmediateFlour.currentStock, 150);
    assert.equal(afterImmediateFlour.availableStock, 150);
    assert.equal(afterImmediateFlour.reservedStock, 0);

    const trackingCards = await listOrdersWithInventoryTracking();
    const cardG = trackingCards.find((card) => card.orderId === orderG.id);
    assert.ok(cardG);
    assert.equal(cardG.inventoryStatus, "DEDUCTED");
    assert.equal(cardG.ingredients.length, 1);
    assert.equal(cardG.ingredients[0].deductedQuantity, 100);
    assert.equal(cardG.totalIngredientCost, 40);

    const detailG = await getOrderInventoryDetail(orderG.id);
    assert.equal(detailG.order.orderNumber, `ORD-G-${suffix}`);
    assert.equal(detailG.order.actualCost, 40);
    assert.equal(detailG.items.length, 1);
    assert.equal(detailG.usages.length, 1);
    assert.equal(detailG.usages[0].isDeducted, true);
    assert.equal(detailG.usages[0].batchReservations[0].status, "DEDUCTED");
    assert.equal(detailG.movements.length, 1);
    assert.equal(detailG.movements[0].type, "DEDUCT_USAGE");
  } finally {
    if (createdIngredientIds.length > 0 || createdOrderIds.length > 0) {
      await prisma.stockMovement.deleteMany({
        where: {
          OR: [
            ...(createdIngredientIds.length > 0
              ? [{ ingredientId: { in: createdIngredientIds } }]
              : []),
            ...(createdOrderIds.length > 0
              ? [{ orderId: { in: createdOrderIds } }]
              : []),
          ],
        },
      });
    }
    if (createdOrderIds.length > 0) {
      await prisma.stockBatchReservation.deleteMany({
        where: { orderId: { in: createdOrderIds } },
      });
      await prisma.orderIngredientUsage.deleteMany({
        where: { orderId: { in: createdOrderIds } },
      });
      await prisma.orderStatusHistory.deleteMany({
        where: { orderId: { in: createdOrderIds } },
      });
      await prisma.orderItem.deleteMany({
        where: { orderId: { in: createdOrderIds } },
      });
    }
    if (createdProductIds.length > 0) {
      await prisma.recipeItem.deleteMany({
        where: { productId: { in: createdProductIds } },
      });
      await prisma.product.deleteMany({
        where: { id: { in: createdProductIds } },
      });
    }
    if (createdIngredientIds.length > 0) {
      await prisma.stockPurchase.deleteMany({
        where: { ingredientId: { in: createdIngredientIds } },
      });
    }
    if (createdOrderIds.length > 0) {
      await prisma.order.deleteMany({
        where: { id: { in: createdOrderIds } },
      });
    }
    if (createdIngredientIds.length > 0) {
      await prisma.ingredient.deleteMany({
        where: { id: { in: createdIngredientIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
  }
});

after(async () => {
  await prisma.$disconnect();
});
