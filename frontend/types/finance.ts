export interface DashboardStats {
  totalOrders: number;
  pendingOrders: number;
  completedOrders: number;
  totalProducts: number;
}

export interface MonthlySales {
  month: number;
  sales: number;
}

export interface MonthlyExpenses {
  month: number;
  expenses: number;
}

export interface ProfitReport {
  totalEstimatedProfit: number;
  totalActualProfit: number;
  profitDifference: number;
  totalOrders: number;
  ordersWithActualProfit: number;
  ordersWithoutActualProfit: number;
}

export interface PopularProduct {
  productId: string | null;
  productName: string;
  totalQuantity: number;
  totalSales: number;
}

export interface IngredientCost {
  ingredientId: string;
  ingredientName: string;
  unit: string;
  currentStock: number;
  currentUnitPrice: number;
  reorderLevel: number;
  averagePurchasePrice: number;
  totalPurchasedQuantity: number;
  totalPurchaseCost: number;
}

export interface StockReport {
  ingredientId: string;
  ingredientName: string;
  unit: string;
  currentStock: number;
  reservedStock: number;
  availableStock: number;
  reorderLevel: number;
  isLowStock: boolean;
}