import { apiRequest } from "@/lib/api/client";
import type {
  DashboardStats,
  MonthlySales,
  MonthlyExpenses,
  ProfitReport,
  PopularProduct,
  IngredientCost,
  StockReport,
} from "@/types/finance";

export const getDashboardStats = (
  month: number,
  year: number,
): Promise<DashboardStats> => {
  return apiRequest<DashboardStats>(
    `/finance/dashboard?month=${month}&year=${year}`,
  );
};

export const getMonthlySales = (year: number): Promise<MonthlySales[]> => {
  return apiRequest<MonthlySales[]>(`/finance/sales?year=${year}`);
};

export const getMonthlyExpenses = (
  year: number,
): Promise<MonthlyExpenses[]> => {
  return apiRequest<MonthlyExpenses[]>(`/finance/expenses?year=${year}`);
};

export const getProfitReport = (
  month: number,
  year: number,
): Promise<ProfitReport> => {
  return apiRequest<ProfitReport>(`/finance/profit?month=${month}&year=${year}`);
};

export const getPopularProducts = (
  month: number,
  year: number,
): Promise<PopularProduct[]> => {
  return apiRequest<PopularProduct[]>(
    `/finance/popular-products?month=${month}&year=${year}`,
  );
};

export const getIngredientCostReport = (
  month: number,
  year: number,
): Promise<IngredientCost[]> => {
  return apiRequest<IngredientCost[]>(
    `/finance/ingredient-costs?month=${month}&year=${year}`,
  );
};

export const getStockReport = (): Promise<StockReport[]> => {
  return apiRequest<StockReport[]>("/finance/stock");
};
