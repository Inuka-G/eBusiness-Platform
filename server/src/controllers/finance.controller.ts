
import type { Request, Response } from "express";
import {
  getDashboardStats,
  getMonthlySales,
  getMonthlyExpenses,
  getProfitReport,
  getPopularProducts,
  getIngredientCostReport,
  getStockReport,
} from "../services/finance.service.js";

const getSelectedPeriod = (req: Request) => {
  const currentDate = new Date();

  const month = Number(req.query.month) || currentDate.getMonth() + 1;
  const year = Number(req.query.year) || currentDate.getFullYear();

  return { month, year };
};

export const dashboardStats = async (req: Request, res: Response) => {
  try {
    const { month, year } = getSelectedPeriod(req);
    const stats = await getDashboardStats(month, year);

    res.status(200).json({ success: true, data: stats });
  } catch (error) {
    console.error("Dashboard stats error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to load dashboard statistics",
    });
  }
};

export const monthlySales = async (req: Request, res: Response) => {
  try {
    const year = Number(req.query.year) || new Date().getFullYear();
    const sales = await getMonthlySales(year);

    res.status(200).json({ success: true, data: sales });
  } catch (error) {
    console.error("Monthly sales error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to load monthly sales",
    });
  }
};

export const monthlyExpenses = async (req: Request, res: Response) => {
  try {
    const year = Number(req.query.year) || new Date().getFullYear();
    const expenses = await getMonthlyExpenses(year);

    res.status(200).json({ success: true, data: expenses });
  } catch (error) {
    console.error("Monthly expenses error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to load monthly expenses",
    });
  }
};

export const profitReport = async (req: Request, res: Response) => {
  try {
    const { month, year } = getSelectedPeriod(req);
    const report = await getProfitReport(month, year);

    res.status(200).json({ success: true, data: report });
  } catch (error) {
    console.error("Profit report error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to load profit report",
    });
  }
};

export const popularProducts = async (req: Request, res: Response) => {
  try {
    const { month, year } = getSelectedPeriod(req);
    const report = await getPopularProducts(month, year);

    res.status(200).json({ success: true, data: report });
  } catch (error) {
    console.error("Popular products error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to load popular products",
    });
  }
};

export const ingredientCostReport = async (
  req: Request,
  res: Response,
) => {
  try {
    const { month, year } = getSelectedPeriod(req);
    const report = await getIngredientCostReport(month, year);

    res.status(200).json({ success: true, data: report });
  } catch (error) {
    console.error("Ingredient cost report error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to load ingredient cost report",
    });
  }
};

export const stockReport = async (_req: Request, res: Response) => {
  try {
    const report = await getStockReport();

    res.status(200).json({ success: true, data: report });
  } catch (error) {
    console.error("Stock report error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to load stock report",
    });
  }
};
