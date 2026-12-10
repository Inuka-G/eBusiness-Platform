import type { Request, Response } from "express";
import {
  InventoryError,
  adjustStockForCancelledOrder,
  checkStockAvailability,
  createIngredient,
  deductActualUsageForOrder,
  getIngredientBatches,
  getIngredientById,
  getLowStockAlerts,
  getOrderInventoryDetail,
  getOrderReservations,
  getProductRecipe,
  listIngredients,
  listOrdersWithInventoryTracking,
  listPurchaseBatches,
  listStockMovements,
  recordManualStockAdjustment,
  recordStockPurchase,
  reserveStockForOrder,
  saveProductRecipe,
  updateIngredient,
} from "../services/inventory.service.js";

const handleControllerError = (
  res: Response,
  error: unknown,
  fallbackMessage: string,
): void => {
  if (error instanceof InventoryError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
      ...(error.details !== undefined ? { details: error.details } : {}),
    });
    return;
  }

  console.error(fallbackMessage, error);
  res.status(500).json({
    success: false,
    message: fallbackMessage,
  });
};

const getSingleParam = (value: string | string[] | undefined): string => {
  if (Array.isArray(value)) {
    return (value[0] ?? "").trim();
  }
  return typeof value === "string" ? value.trim() : "";
};

const getSingleQuery = (value: unknown): string | undefined => {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  if (Array.isArray(value) && typeof value[0] === "string") {
    const trimmed = value[0].trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  return undefined;
};

const parseBooleanQuery = (value: unknown): boolean => {
  const str = getSingleQuery(value)?.toLowerCase();
  return str === "true" || str === "1";
};

const withOrderIdFromParam = (req: Request): unknown => {
  const paramOrderId = getSingleParam(req.params.orderId);
  if (!paramOrderId) {
    return req.body;
  }

  if (req.body === undefined || req.body === null) {
    return { orderId: paramOrderId };
  }

  if (typeof req.body !== "object" || Array.isArray(req.body)) {
    return req.body;
  }

  return {
    ...(req.body as Record<string, unknown>),
    orderId: paramOrderId,
  };
};

// ---------------------------------------------------------------------------
// Ingredients
// ---------------------------------------------------------------------------

export const getIngredients = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const search = getSingleQuery(req.query.search);
    const lowStockOnly = parseBooleanQuery(req.query.lowStockOnly);
    const data = await listIngredients({ search, lowStockOnly });
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error, "Failed to load ingredients");
  }
};

export const getIngredient = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const id = getSingleParam(req.params.id);
    const includeDepleted = parseBooleanQuery(req.query.includeDepleted);
    const data = await getIngredientById(id, includeDepleted);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error, "Failed to load ingredient");
  }
};

export const createIngredientHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const data = await createIngredient(req.body);
    res.status(201).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error, "Failed to create ingredient");
  }
};

export const updateIngredientHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const id = getSingleParam(req.params.id);
    const data = await updateIngredient(id, req.body);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error, "Failed to update ingredient");
  }
};

export const getIngredientBatchesHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const id = getSingleParam(req.params.id);
    const includeDepleted = parseBooleanQuery(req.query.includeDepleted);
    const data = await getIngredientBatches(id, includeDepleted);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error, "Failed to load ingredient batches");
  }
};

// ---------------------------------------------------------------------------
// Purchases & FIFO Batches
// ---------------------------------------------------------------------------

export const createPurchaseHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const data = await recordStockPurchase(req.body, req.user?.id);
    res.status(201).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error, "Failed to record stock purchase");
  }
};

export const getBatchesHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const ingredientId = getSingleQuery(req.query.ingredientId);
    const includeDepleted = parseBooleanQuery(req.query.includeDepleted);
    const data = await listPurchaseBatches({ ingredientId, includeDepleted });
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error, "Failed to load purchase batches");
  }
};

// ---------------------------------------------------------------------------
// Availability Check, Reservations, Usage Deduction & Cancellations
// ---------------------------------------------------------------------------

export const checkAvailabilityHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const data = await checkStockAvailability(req.body);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error, "Failed to check stock availability");
  }
};

export const reserveForOrderHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const payload = withOrderIdFromParam(req);
    const data = await reserveStockForOrder(payload);
    res.status(201).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error, "Failed to reserve stock for order");
  }
};

export const getOrderReservationsHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const orderId = getSingleParam(req.params.orderId);
    const data = await getOrderReservations(orderId);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error, "Failed to load order reservations");
  }
};

export const deductUsageForOrderHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const payload = withOrderIdFromParam(req);
    const data = await deductActualUsageForOrder(payload);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(
      res,
      error,
      "Failed to deduct actual ingredient usage",
    );
  }
};

export const cancelOrderStockHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const payload = withOrderIdFromParam(req);
    const data = await adjustStockForCancelledOrder(payload);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(
      res,
      error,
      "Failed to adjust stock for cancelled order",
    );
  }
};

// ---------------------------------------------------------------------------
// Manual Adjustments, Movements & Low-Stock Alerts
// ---------------------------------------------------------------------------

export const createAdjustmentHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const data = await recordManualStockAdjustment(req.body, req.user?.id);
    res.status(201).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error, "Failed to record stock adjustment");
  }
};

export const getMovementsHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const filters = {
      ingredientId: getSingleQuery(req.query.ingredientId),
      orderId: getSingleQuery(req.query.orderId),
      stockPurchaseId: getSingleQuery(req.query.stockPurchaseId),
      type: getSingleQuery(req.query.type),
      startDate: getSingleQuery(req.query.startDate),
      endDate: getSingleQuery(req.query.endDate),
      limit: getSingleQuery(req.query.limit),
    };
    const data = await listStockMovements(filters);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error, "Failed to load stock movements");
  }
};

export const getLowStockAlertsHandler = async (
  _req: Request,
  res: Response,
): Promise<void> => {
  try {
    const data = await getLowStockAlerts();
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error, "Failed to load low-stock alerts");
  }
};

// ---------------------------------------------------------------------------
// Product Recipe Configuration
// ---------------------------------------------------------------------------

export const getProductRecipeHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const productId = getSingleParam(req.params.productId);
    const data = await getProductRecipe(productId);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error, "Failed to load product recipe");
  }
};

export const saveProductRecipeHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const productId = getSingleParam(req.params.productId);
    const data = await saveProductRecipe(productId, req.body);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error, "Failed to save product recipe");
  }
};

// ---------------------------------------------------------------------------
// Order Ingredient Tracking Cards & Order Detail
// ---------------------------------------------------------------------------

export const getOrdersTrackingHandler = async (
  _req: Request,
  res: Response,
): Promise<void> => {
  try {
    const data = await listOrdersWithInventoryTracking();
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(
      res,
      error,
      "Failed to load orders with inventory tracking",
    );
  }
};

export const getOrderInventoryDetailHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const orderId = getSingleParam(req.params.orderId);
    const data = await getOrderInventoryDetail(orderId);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error, "Failed to load order inventory details");
  }
};
