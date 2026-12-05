
import type {
  DashboardStats,
  MonthlySales,
  MonthlyExpenses,
  ProfitReport,
  PopularProduct,
  IngredientCost,
  StockReport,
} from "@/types/finance";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";

export const getDashboardStats = async (
  month: number,
  year: number,
): Promise<DashboardStats> => {
  const response = await fetch(
    `${API_URL}/finance/dashboard?month=${month}&year=${year}`,
  );

  if (!response.ok) {
    throw new Error("Failed to fetch dashboard statistics");
  }

  const result = await response.json();
  return result.data;
};

export const getMonthlySales = async (
  year: number,
): Promise<MonthlySales[]> => {
  const response = await fetch(`${API_URL}/finance/sales?year=${year}`);

  if (!response.ok) {
    throw new Error("Failed to fetch monthly sales");
  }

  const result = await response.json();
  return result.data;
};

export const getMonthlyExpenses = async (
  year: number,
): Promise<MonthlyExpenses[]> => {
  const response = await fetch(`${API_URL}/finance/expenses?year=${year}`);

  if (!response.ok) {
    throw new Error("Failed to fetch monthly expenses");
  }

  const result = await response.json();
  return result.data;
};

export const getProfitReport = async (
  month: number,
  year: number,
): Promise<ProfitReport> => {
  const response = await fetch(
    `${API_URL}/finance/profit?month=${month}&year=${year}`,
  );

  if (!response.ok) {
    throw new Error("Failed to fetch profit report");
  }

  const result = await response.json();
  return result.data;
};

export const getPopularProducts = async (
  month: number,
  year: number,
): Promise<PopularProduct[]> => {
  const response = await fetch(
    `${API_URL}/finance/popular-products?month=${month}&year=${year}`,
  );

  if (!response.ok) {
    throw new Error("Failed to fetch popular products");
  }

  const result = await response.json();
  return result.data;
};

export const getIngredientCostReport = async (
  month: number,
  year: number,
): Promise<IngredientCost[]> => {
  const response = await fetch(
    `${API_URL}/finance/ingredient-costs?month=${month}&year=${year}`,
  );

  if (!response.ok) {
    throw new Error("Failed to fetch ingredient cost report");
  }

  const result = await response.json();
  return result.data;
};

export const getStockReport = async (): Promise<StockReport[]> => {
  const response = await fetch(`${API_URL}/finance/stock`);

  if (!response.ok) {
    throw new Error("Failed to fetch stock report");
  }

  const result = await response.json();
  return result.data;
};
