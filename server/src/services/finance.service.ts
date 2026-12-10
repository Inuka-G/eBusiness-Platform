
import prisma from "../config/database.js";

// Get the date range for a selected month.
const getMonthRange = (month?: number, year?: number) => {
  const currentDate = new Date();

  const selectedMonth = month ?? currentDate.getMonth() + 1;
  const selectedYear = year ?? currentDate.getFullYear();

  return {
    startDate: new Date(selectedYear, selectedMonth - 1, 1),
    endDate: new Date(selectedYear, selectedMonth, 1),
  };
};

// Dashboard statistics for a selected month.
export const getDashboardStats = async (
  month?: number,
  year?: number,
) => {
  const { startDate, endDate } = getMonthRange(month, year);

  const orderDateFilter = {
    createdAt: {
      gte: startDate,
      lt: endDate,
    },
  };

  const [
    totalOrders,
    pendingOrders,
    completedOrders,
    totalProducts,
  ] = await Promise.all([
    prisma.order.count({
      where: orderDateFilter,
    }),
    prisma.order.count({
      where: {
        ...orderDateFilter,
        status: "PENDING_REVIEW",
      },
    }),
    prisma.order.count({
      where: {
        ...orderDateFilter,
        status: "DELIVERED",
      },
    }),
    prisma.product.count(),
  ]);

  return {
    totalOrders,
    pendingOrders,
    completedOrders,
    totalProducts,
  };
};

// Monthly sales breakdown for a selected year.
export const getMonthlySales = async (year: number) => {
  const payments = await prisma.payment.findMany({
    where: {
      status: { in: ["PAID", "PARTIAL"] },
      paidAt: {
        gte: new Date(year, 0, 1),
        lt: new Date(year + 1, 0, 1),
      },
    },
    select: {
      amount: true,
      paidAt: true,
    },
  });

  return Array.from({ length: 12 }, (_, index) => {
    const monthPayments = payments.filter(
      (payment) => payment.paidAt?.getMonth() === index,
    );

    return {
      month: index + 1,
      sales: monthPayments.reduce(
        (total, payment) => total + Number(payment.amount),
        0,
      ),
    };
  });
};

// Monthly expense breakdown for a selected year (manual expenses + stock purchases).
export const getMonthlyExpenses = async (year: number) => {
  const startDate = new Date(year, 0, 1);
  const endDate = new Date(year + 1, 0, 1);

  const [expenses, stockPurchases] = await Promise.all([
    prisma.expense.findMany({
      where: {
        expenseDate: {
          gte: startDate,
          lt: endDate,
        },
      },
      select: {
        amount: true,
        expenseDate: true,
      },
    }),
    prisma.stockPurchase.findMany({
      where: {
        purchaseDate: {
          gte: startDate,
          lt: endDate,
        },
      },
      select: {
        totalCost: true,
        purchaseDate: true,
      },
    }),
  ]);

  return Array.from({ length: 12 }, (_, index) => {
    const monthExpenses = expenses.filter(
      (expense) => expense.expenseDate.getMonth() === index,
    );
    const monthPurchases = stockPurchases.filter(
      (purchase) => purchase.purchaseDate.getMonth() === index,
    );

    const expenseTotal = monthExpenses.reduce(
      (total, expense) => total + Number(expense.amount),
      0,
    );
    const purchaseTotal = monthPurchases.reduce(
      (total, purchase) => total + Number(purchase.totalCost),
      0,
    );

    return {
      month: index + 1,
      expenses: expenseTotal + purchaseTotal,
    };
  });
};

// Estimated and actual profit for orders created in a selected month.
export const getProfitReport = async (
  month?: number,
  year?: number,
) => {
  const { startDate, endDate } = getMonthRange(month, year);

  const orders = await prisma.order.findMany({
    where: {
      createdAt: {
        gte: startDate,
        lt: endDate,
      },
      status: {
        not: "CANCELLED",
      },
    },
    select: {
      estimatedProfit: true,
      actualProfit: true,
    },
  });

  const totalEstimatedProfit = orders.reduce(
    (total, order) => total + Number(order.estimatedProfit),
    0,
  );

  const ordersWithActualProfit = orders.filter(
    (order) => order.actualProfit !== null,
  );

  const totalActualProfit = ordersWithActualProfit.reduce(
    (total, order) => total + Number(order.actualProfit),
    0,
  );

  const estimatedProfitForActualOrders = ordersWithActualProfit.reduce(
    (total, order) => total + Number(order.estimatedProfit),
    0,
  );

  return {
    totalEstimatedProfit,
    totalActualProfit,
    profitDifference:
      totalActualProfit - estimatedProfitForActualOrders,
    totalOrders: orders.length,
    ordersWithActualProfit: ordersWithActualProfit.length,
    ordersWithoutActualProfit:
      orders.length - ordersWithActualProfit.length,
  };
};

// Five most popular products for orders created in a selected month.
export const getPopularProducts = async (
  month?: number,
  year?: number,
) => {
  const { startDate, endDate } = getMonthRange(month, year);

  const products = await prisma.orderItem.groupBy({
    by: ["productId", "itemName"],
    where: {
      order: {
        createdAt: {
          gte: startDate,
          lt: endDate,
        },
        status: {
          not: "CANCELLED",
        },
      },
    },
    _sum: {
      quantity: true,
      subtotal: true,
    },
    orderBy: {
      _sum: {
        quantity: "desc",
      },
    },
    take: 5,
  });

  return products.map((product) => ({
    productId: product.productId,
    productName: product.itemName,
    totalQuantity: Number(product._sum.quantity ?? 0),
    totalSales: Number(product._sum.subtotal ?? 0),
  }));
};

// Ingredient purchases recorded during a selected month.
export const getIngredientCostReport = async (
  month?: number,
  year?: number,
) => {
  const { startDate, endDate } = getMonthRange(month, year);

  const ingredients = await prisma.ingredient.findMany({
    select: {
      id: true,
      name: true,
      unit: true,
      currentStock: true,
      currentUnitPrice: true,
      reorderLevel: true,
      stockPurchases: {
        where: {
          purchaseDate: {
            gte: startDate,
            lt: endDate,
          },
        },
        select: {
          quantity: true,
          unitPrice: true,
          totalCost: true,
          purchaseDate: true,
        },
        orderBy: {
          purchaseDate: "desc",
        },
      },
    },
    orderBy: {
      name: "asc",
    },
  });

  return ingredients.map((ingredient) => {
    const totalPurchaseCost = ingredient.stockPurchases.reduce(
      (total, purchase) => total + Number(purchase.totalCost),
      0,
    );

    const totalPurchasedQuantity = ingredient.stockPurchases.reduce(
      (total, purchase) => total + Number(purchase.quantity),
      0,
    );

    const averagePurchasePrice =
      totalPurchasedQuantity > 0
        ? totalPurchaseCost / totalPurchasedQuantity
        : Number(ingredient.currentUnitPrice);

    return {
      ingredientId: ingredient.id,
      ingredientName: ingredient.name,
      unit: ingredient.unit,
      currentStock: Number(ingredient.currentStock),
      currentUnitPrice: Number(ingredient.currentUnitPrice),
      reorderLevel: Number(ingredient.reorderLevel),
      averagePurchasePrice,
      totalPurchasedQuantity,
      totalPurchaseCost,
    };
  });
};

// Current stock snapshot (not restricted by month).
export const getStockReport = async () => {
  const ingredients = await prisma.ingredient.findMany({
    select: {
      id: true,
      name: true,
      unit: true,
      currentStock: true,
      reservedStock: true,
      reorderLevel: true,
    },
    orderBy: {
      name: "asc",
    },
  });

  return ingredients.map((ingredient) => {
    const currentStock = Number(ingredient.currentStock);
    const reservedStock = Number(ingredient.reservedStock);
    const reorderLevel = Number(ingredient.reorderLevel);
    const availableStock = currentStock - reservedStock;

    return {
      ingredientId: ingredient.id,
      ingredientName: ingredient.name,
      unit: ingredient.unit,
      currentStock,
      reservedStock,
      availableStock,
      reorderLevel,
      isLowStock: availableStock <= reorderLevel,
    };
  });
};
