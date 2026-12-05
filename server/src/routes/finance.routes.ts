import { Router } from "express";
import {
  dashboardStats,
  monthlySales,
  monthlyExpenses,
  profitReport,
  popularProducts,
  ingredientCostReport,
  stockReport
} from "../controllers/finance.controller.js";

const router = Router();

router.get("/dashboard", dashboardStats);
router.get("/sales", monthlySales);
router.get("/expenses", monthlyExpenses);
router.get("/profit", profitReport);
router.get("/popular-products", popularProducts);
router.get("/ingredient-costs", ingredientCostReport);
router.get("/stock", stockReport);

export default router;