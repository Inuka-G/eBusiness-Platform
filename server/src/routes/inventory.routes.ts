import { Router } from "express";
import {
  cancelOrderStockHandler,
  checkAvailabilityHandler,
  createAdjustmentHandler,
  createIngredientHandler,
  createPurchaseHandler,
  deductUsageForOrderHandler,
  getBatchesHandler,
  getIngredient,
  getIngredientBatchesHandler,
  getIngredients,
  getLowStockAlertsHandler,
  getMovementsHandler,
  getOrderInventoryDetailHandler,
  getOrderReservationsHandler,
  getOrdersTrackingHandler,
  getProductRecipeHandler,
  reserveForOrderHandler,
  saveProductRecipeHandler,
  updateIngredientHandler,
} from "../controllers/inventory.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/rbac.middleware.js";

const router = Router();

// All ingredient inventory management routes are restricted to the business owner
router.use(authenticate, requireRole("OWNER"));

// Ingredients
router.get("/ingredients", getIngredients);
router.post("/ingredients", createIngredientHandler);
router.get("/ingredients/:id", getIngredient);
router.patch("/ingredients/:id", updateIngredientHandler);
router.get("/ingredients/:id/batches", getIngredientBatchesHandler);

// Stock purchases & FIFO batches
router.post("/purchases", createPurchaseHandler);
router.get("/batches", getBatchesHandler);

// Availability check, FIFO reservations, actual deductions & cancellations
router.post("/check-availability", checkAvailabilityHandler);
router.post("/reservations", reserveForOrderHandler);
router.get("/orders-tracking", getOrdersTrackingHandler);
router.post("/orders/:orderId/reserve", reserveForOrderHandler);
router.get("/orders/:orderId/reservations", getOrderReservationsHandler);
router.get("/orders/:orderId/detail", getOrderInventoryDetailHandler);
router.post("/orders/:orderId/deduct", deductUsageForOrderHandler);
router.post("/orders/:orderId/cancel", cancelOrderStockHandler);

// Manual adjustments, audit movements & low-stock alerts
router.post("/adjustments", createAdjustmentHandler);
router.get("/movements", getMovementsHandler);
router.get("/alerts/low-stock", getLowStockAlertsHandler);

// Product recipe configuration
router.get("/products/:productId/recipe", getProductRecipeHandler);
router.put("/products/:productId/recipe", saveProductRecipeHandler);

export default router;
