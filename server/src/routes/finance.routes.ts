import { Router } from "express";
import {
  dashboardStats,
  monthlySales,
  monthlyExpenses,
  profitReport,
  popularProducts,
  ingredientCostReport,
  stockReport,
} from "../controllers/finance.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/rbac.middleware.js";

const router = Router();

router.use(authenticate, requireRole("OWNER"));

router.get("/dashboard", dashboardStats);
router.get("/sales", monthlySales);
router.get("/expenses", monthlyExpenses);
router.get("/profit", profitReport);
router.get("/popular-products", popularProducts);
router.get("/ingredient-costs", ingredientCostReport);
router.get("/stock", stockReport);

export default router;