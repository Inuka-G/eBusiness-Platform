
"use client";

import { useEffect, useMemo, useState } from "react";

import {
  getDashboardStats,
  getMonthlySales,
  getMonthlyExpenses,
  getProfitReport,
  getPopularProducts,
  getIngredientCostReport,
  getStockReport,
} from "@/lib/api/finance";

import type {
  DashboardStats,
  MonthlySales,
  MonthlyExpenses,
  ProfitReport,
  PopularProduct,
  IngredientCost,
  StockReport,
} from "@/types/finance";

const formatLKR = (amount: number) =>
  new Intl.NumberFormat("en-LK", {
    style: "currency",
    currency: "LKR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);

const formatNumber = (value: number) =>
  new Intl.NumberFormat("en-LK").format(value);

const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export default function FinancePage() {
  const [month, setMonth] = useState<number | null>(null);
  const [year, setYear] = useState<number | null>(null);
  const [currentYear, setCurrentYear] = useState<number | null>(null);

  const [dashboard, setDashboard] =
    useState<DashboardStats | null>(null);

  const [sales, setSales] = useState<MonthlySales[]>([]);
  const [expenses, setExpenses] = useState<MonthlyExpenses[]>([]);

  const [profit, setProfit] =
    useState<ProfitReport | null>(null);

  const [products, setProducts] =
    useState<PopularProduct[]>([]);

  const [ingredients, setIngredients] =
    useState<IngredientCost[]>([]);

  const [stock, setStock] = useState<StockReport[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [printMode, setPrintMode] = useState<"finance" | "lowStock">("finance");

  // Initialize current month and year after the component mounts.
  useEffect(() => {
    const currentDate = new Date();

    const currentMonth = currentDate.getMonth() + 1;
    const year = currentDate.getFullYear();

    setMonth(currentMonth);
    setYear(year);
    setCurrentYear(year);
  }, []);

  // Load financial reports when the selected month or year changes.
  useEffect(() => {
    if (month === null || year === null) return;

    let isMounted = true;

    const loadReports = async () => {
      setLoading(true);
      setError("");

      try {
        const [
          dashboardData,
          salesData,
          expensesData,
          profitData,
          productsData,
          ingredientData,
          stockData,
        ] = await Promise.all([
          getDashboardStats(month, year),
          getMonthlySales(year),
          getMonthlyExpenses(year),
          getProfitReport(month, year),
          getPopularProducts(month, year),
          getIngredientCostReport(month, year),
          getStockReport(),
        ]);

        if (!isMounted) return;

        setDashboard(dashboardData);
        setSales(salesData);
        setExpenses(expensesData);
        setProfit(profitData);
        setProducts(productsData);
        setIngredients(ingredientData);
        setStock(stockData);
      } catch (err) {
        console.error("Finance reports loading error:", err);

        if (isMounted) {
          setError(
            "Unable to load financial reports. Please check the backend connection and try again."
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadReports();

    return () => {
      isMounted = false;
    };
  }, [month, year]);

  const selectedSales = useMemo(
    () => sales.find((item) => item.month === month)?.sales ?? 0,
    [sales, month]
  );

  const selectedExpenses = useMemo(
    () =>
      expenses.find((item) => item.month === month)?.expenses ?? 0,
    [expenses, month]
  );

  const selectedMonthLabel =
    month !== null && year !== null
      ? `${monthNames[month - 1]} ${year}`
      : "Loading...";

  const estimatedProfit = profit?.totalEstimatedProfit ?? 0;
  const actualProfit = profit?.totalActualProfit ?? 0;

  const totalLowStock = stock.filter(
    (item) => item.isLowStock
  ).length;

  const handlePrint = (mode: "finance" | "lowStock") => {
    setPrintMode(mode);
    setTimeout(() => {
      window.print();
    }, 50);
  };

  const reportCards = [
    {
      title: "Gross Sales",
      value: formatLKR(selectedSales),
      icon: "payments",
      color: "text-secondary",
      background: "bg-secondary-container",
      description: selectedMonthLabel,
    },
    {
      title: "Recorded Expenses",
      value: formatLKR(selectedExpenses),
      icon: "receipt_long",
      color: "text-primary",
      background: "bg-surface-variant",
      description: selectedMonthLabel,
    },
    {
      title: "Estimated Profit",
      value: formatLKR(estimatedProfit),
      icon: "trending_up",
      color: "text-secondary",
      background: "bg-secondary-container",
      description: "Currently all recorded orders",
    },
    {
      title: "Low-Stock Items",
      value: formatNumber(totalLowStock),
      icon: "warning",
      color: "text-error",
      background: "bg-error-container",
      description: "Current stock status",
    },
  ];

  const maximumSales = Math.max(
    ...sales.map((item) => item.sales),
    1
  );

  const maximumExpenses = Math.max(
    ...expenses.map((item) => item.expenses),
    1
  );

  return (
    <main className="flex min-h-screen flex-col gap-8 p-6 sm:p-8 lg:p-10">
      {/* Page heading */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-headline text-3xl font-bold tracking-tight text-on-surface sm:text-4xl">
            Reports &amp; Analytics
          </h1>

          <p className="mt-2 text-sm text-on-surface-variant">
            Review your kitchen's financial and operational performance.
          </p>
        </div>
      </div>

      {/* Month and year filters */}
      <section className="flex flex-wrap items-end gap-4 rounded-lg border border-outline-variant/40 bg-surface-container-lowest p-5 print:hidden">
        <div className="flex flex-col gap-2">
          <label
            htmlFor="report-month"
            className="text-sm font-bold text-on-surface-variant"
          >
            Report Month
          </label>

          <select
            id="report-month"
            value={month ?? ""}
            onChange={(event) => setMonth(Number(event.target.value))}
            disabled={month === null}
            className="min-w-44 rounded-md border border-outline-variant bg-white px-4 py-2.5 text-sm text-on-surface"
          >
            {monthNames.map((name, index) => (
              <option key={index + 1} value={index + 1}>
                {name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-2">
          <label
            htmlFor="report-year"
            className="text-sm font-bold text-on-surface-variant"
          >
            Report Year
          </label>

          <select
            id="report-year"
            value={year ?? ""}
            onChange={(event) => setYear(Number(event.target.value))}
            disabled={year === null}
            className="min-w-32 rounded-md border border-outline-variant bg-white px-4 py-2.5 text-sm text-on-surface"
          >
            {currentYear !== null &&
              Array.from({ length: 5 }, (_, index) => {
                const selectedYear = currentYear - index;

                return (
                  <option key={selectedYear} value={selectedYear}>
                    {selectedYear}
                  </option>
                );
              })}
          </select>
        </div>

        <p className="pb-2 text-sm text-on-surface-variant print:hidden">
          Showing reports for{" "}
          <span className="font-bold text-primary">
            {selectedMonthLabel}
          </span>
        </p>

        <button
          type="button"
          onClick={() => handlePrint("finance")}
          disabled={loading}
          className="ml-auto inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-sm font-bold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50 print:hidden"
        >
          <span className="material-symbols-outlined text-lg" aria-hidden="true">
            download
          </span>
          Save as PDF
        </button>
      </section>

      {/* Error message */}
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-error/30 bg-error-container p-4 text-sm text-error"
        >
          {error}
        </div>
      )}

      {/* Financial summary cards */}
      <div className="space-y-6 print:hidden">
      <section>
        <div className="mb-4">
          <h2 className="font-headline text-2xl font-bold text-on-surface">
            Financial Overview
          </h2>

          <p className="mt-1 text-sm text-on-surface-variant">
            Summary for {selectedMonthLabel}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {reportCards.map((card) => (
            <article
              key={card.title}
              className="flex items-start justify-between gap-4 rounded-lg border border-outline-variant/40 bg-surface-container-lowest p-5 shadow-sm"
            >
              <div className="min-w-0">
                <p className="text-xs font-bold text-on-surface-variant">
                  {card.title}
                </p>

                <p className="mt-3 break-words font-headline text-2xl font-bold text-on-surface">
                  {loading ? "Loading..." : card.value}
                </p>

                <p className="mt-2 text-xs text-on-surface-variant">
                  {card.description}
                </p>
              </div>

              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${card.background} ${card.color}`}
              >
                <span className="material-symbols-outlined text-xl">
                  {card.icon}
                </span>
              </span>
            </article>
          ))}
        </div>
      </section>

      {/* Monthly sales and expenses */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="rounded-lg border border-outline-variant/40 bg-surface-container-lowest p-6">
          <h2 className="font-headline text-2xl font-bold text-on-surface">
            Monthly Sales
          </h2>

          <p className="mt-1 text-sm text-on-surface-variant">
            Recorded payments by month in {year ?? "..."}
          </p>

          <div className="mt-6 flex flex-col gap-4">
            {loading ? (
              <p className="text-sm text-on-surface-variant">
                Loading sales...
              </p>
            ) : (
              sales.map((item) => (
                <div key={item.month}>
                  <div className="mb-1 flex justify-between gap-3 text-sm">
                    <span className="text-on-surface-variant">
                      {monthNames[item.month - 1]}
                    </span>

                    <span className="font-bold text-on-surface">
                      {formatLKR(item.sales)}
                    </span>
                  </div>

                  <div className="h-2 overflow-hidden rounded-full bg-surface-container">
                    <div
                      className="h-full rounded-full bg-secondary"
                      style={{
                        width: `${(item.sales / maximumSales) * 100}%`,
                      }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-lg border border-outline-variant/40 bg-surface-container-lowest p-6">
          <h2 className="font-headline text-2xl font-bold text-on-surface">
            Monthly Expenses
          </h2>

          <p className="mt-1 text-sm text-on-surface-variant">
            Recorded expenses by month in {year ?? "..."}
          </p>

          <div className="mt-6 flex flex-col gap-4">
            {loading ? (
              <p className="text-sm text-on-surface-variant">
                Loading expenses...
              </p>
            ) : (
              expenses.map((item) => (
                <div key={item.month}>
                  <div className="mb-1 flex justify-between gap-3 text-sm">
                    <span className="text-on-surface-variant">
                      {monthNames[item.month - 1]}
                    </span>

                    <span className="font-bold text-on-surface">
                      {formatLKR(item.expenses)}
                    </span>
                  </div>

                  <div className="h-2 overflow-hidden rounded-full bg-surface-container">
                    <div
                      className="h-full rounded-full bg-primary-container"
                      style={{
                        width: `${(item.expenses / maximumExpenses) * 100}%`,
                      }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Profit comparison */}
      <section className="rounded-lg border border-outline-variant/40 bg-surface-container-lowest p-6">
        <h2 className="font-headline text-2xl font-bold text-on-surface">
          Estimated vs Actual Profit
        </h2>

        <p className="mt-1 text-sm text-on-surface-variant">
          Recorded profit comparison for all available orders
        </p>

        {loading ? (
          <p className="mt-6 text-sm text-on-surface-variant">
            Loading profit report...
          </p>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-3">
            <div>
              <p className="text-sm text-on-surface-variant">
                Estimated Profit
              </p>

              <p className="mt-2 font-headline text-2xl font-bold text-on-surface">
                {formatLKR(estimatedProfit)}
              </p>
            </div>

            <div>
              <p className="text-sm text-on-surface-variant">
                Actual Profit Recorded
              </p>

              <p className="mt-2 font-headline text-2xl font-bold text-secondary">
                {formatLKR(actualProfit)}
              </p>
            </div>

            <div>
              <p className="text-sm text-on-surface-variant">
                Profit Difference
              </p>

              <p className="mt-2 font-headline text-2xl font-bold text-primary">
                {formatLKR(profit?.profitDifference ?? 0)}
              </p>
            </div>
          </div>
        )}

        {!loading && profit && (
          <p className="mt-5 text-xs text-on-surface-variant">
            Actual profit is calculated only for orders where actual profit
            has been recorded. {profit.ordersWithActualProfit} orders have
            recorded actual profit.
          </p>
        )}
      </section>

      {/* Order statistics */}
      <section className="rounded-lg border border-outline-variant/40 bg-surface-container-lowest p-6">
        <h2 className="font-headline text-2xl font-bold text-on-surface">
          Order Statistics
        </h2>

        <p className="mt-1 text-sm text-on-surface-variant">
          Current order overview
        </p>

        <div className="mt-6 grid grid-cols-2 gap-5 sm:grid-cols-4">
          {[
            {
              title: "Total Orders",
              value: dashboard?.totalOrders ?? 0,
            },
            {
              title: "Pending Review",
              value: dashboard?.pendingOrders ?? 0,
            },
            {
              title: "Completed Orders",
              value: dashboard?.completedOrders ?? 0,
            },
            {
              title: "Products",
              value: dashboard?.totalProducts ?? 0,
            },
          ].map((item) => (
            <div key={item.title}>
              <p className="text-sm text-on-surface-variant">
                {item.title}
              </p>

              <p className="mt-2 font-headline text-3xl font-bold text-on-surface">
                {loading ? "—" : formatNumber(item.value)}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Best-selling products */}
      <section className="rounded-lg border border-outline-variant/40 bg-surface-container-lowest p-6">
        <h2 className="font-headline text-2xl font-bold text-on-surface">
          Best-Selling Products
        </h2>

        <p className="mt-1 text-sm text-on-surface-variant">
          Products ranked by ordered quantity
        </p>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[500px] text-left text-sm">
            <thead>
              <tr className="border-b border-outline-variant text-xs text-on-surface-variant">
                <th className="px-3 py-3">Product</th>
                <th className="px-3 py-3 text-right">Quantity</th>
                <th className="px-3 py-3 text-right">Sales</th>
              </tr>
            </thead>

            <tbody>
              {!loading && products.length === 0 ? (
                <tr>
                  <td
                    colSpan={3}
                    className="px-3 py-8 text-center text-on-surface-variant"
                  >
                    No product sales recorded yet.
                  </td>
                </tr>
              ) : (
                products.map((product, index) => (
                  <tr
                    key={`${product.productId ?? "custom"}-${product.productName}-${index}`}
                    className="border-b border-outline-variant/30"
                  >
                    <td className="px-3 py-4 font-bold text-on-surface">
                      {product.productName}
                    </td>

                    <td className="px-3 py-4 text-right text-on-surface-variant">
                      {formatNumber(product.totalQuantity)}
                    </td>

                    <td className="px-3 py-4 text-right font-bold text-on-surface">
                      {formatLKR(product.totalSales)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Ingredient costs */}
      <section className="rounded-lg border border-outline-variant/40 bg-surface-container-lowest p-6">
        <h2 className="font-headline text-2xl font-bold text-on-surface">
          Ingredient Cost Report
        </h2>

        <p className="mt-1 text-sm text-on-surface-variant">
          Current ingredient costs and recorded purchase totals
        </p>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[650px] text-left text-sm">
            <thead>
              <tr className="border-b border-outline-variant text-xs text-on-surface-variant">
                <th className="px-3 py-3">Ingredient</th>
                <th className="px-3 py-3 text-right">Current Stock</th>
                <th className="px-3 py-3 text-right">Unit Price</th>
                <th className="px-3 py-3 text-right">Avg. Purchase Price</th>
                <th className="px-3 py-3 text-right">Total Purchase Cost</th>
              </tr>
            </thead>

            <tbody>
              {!loading && ingredients.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-3 py-8 text-center text-on-surface-variant"
                  >
                    No ingredient purchase records available.
                  </td>
                </tr>
              ) : (
                ingredients.map((item) => (
                  <tr
                    key={item.ingredientId}
                    className="border-b border-outline-variant/30"
                  >
                    <td className="px-3 py-4 font-bold text-on-surface">
                      {item.ingredientName}
                    </td>

                    <td className="px-3 py-4 text-right text-on-surface-variant">
                      {item.currentStock} {item.unit}
                    </td>

                    <td className="px-3 py-4 text-right text-on-surface-variant">
                      {formatLKR(item.currentUnitPrice)}
                    </td>

                    <td className="px-3 py-4 text-right text-on-surface-variant">
                      {formatLKR(item.averagePurchasePrice)}
                    </td>

                    <td className="px-3 py-4 text-right font-bold text-on-surface">
                      {formatLKR(item.totalPurchaseCost)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Current stock report */}
      <section className="rounded-lg border border-outline-variant/40 bg-surface-container-lowest p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-headline text-2xl font-bold text-on-surface">
              Current Stock Report
            </h2>

            <p className="mt-1 text-sm text-on-surface-variant">
              Current ingredient availability and reorder levels
            </p>
          </div>

          <button
            type="button"
            onClick={() => handlePrint("lowStock")}
            disabled={loading || totalLowStock === 0}
            title="Save low-stock items as PDF"
            aria-label="Save low-stock items as PDF"
            className="inline-flex items-center gap-2 rounded-lg border border-outline-variant bg-surface-container-low px-3.5 py-2 text-sm font-bold text-on-surface transition-colors hover:bg-surface-container disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              download
            </span>
            Low-Stock List ({totalLowStock})
          </button>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead>
              <tr className="border-b border-outline-variant text-xs text-on-surface-variant">
                <th className="px-3 py-3">Ingredient</th>
                <th className="px-3 py-3 text-right">Current Stock</th>
                <th className="px-3 py-3 text-right">Reserved</th>
                <th className="px-3 py-3 text-right">Available</th>
                <th className="px-3 py-3 text-right">Reorder Level</th>
                <th className="px-3 py-3 text-right">Status</th>
              </tr>
            </thead>

            <tbody>
              {!loading && stock.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-3 py-8 text-center text-on-surface-variant"
                  >
                    No stock records available.
                  </td>
                </tr>
              ) : (
                stock.map((item) => (
                  <tr
                    key={item.ingredientId}
                    className="border-b border-outline-variant/30"
                  >
                    <td className="px-3 py-4 font-bold text-on-surface">
                      {item.ingredientName}
                    </td>

                    <td className="px-3 py-4 text-right">
                      {item.currentStock} {item.unit}
                    </td>

                    <td className="px-3 py-4 text-right">
                      {item.reservedStock} {item.unit}
                    </td>

                    <td className="px-3 py-4 text-right font-bold">
                      {item.availableStock} {item.unit}
                    </td>

                    <td className="px-3 py-4 text-right">
                      {item.reorderLevel} {item.unit}
                    </td>

                    <td className="px-3 py-4 text-right">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          item.isLowStock
                            ? "bg-error-container text-error"
                            : "bg-secondary-container text-secondary"
                        }`}
                      >
                        {item.isLowStock ? "Low Stock" : "In Stock"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
      </div>

      {/* Clean print-only report */}
      <section className="hidden print:block print:pt-4">
        {printMode === "finance" ? (
          <>
            <div className="border-b-2 border-neutral-800 pb-3">
              <h2 className="text-xl font-bold text-neutral-900">
                Monthly Financial Summary
              </h2>
              <p className="mt-1 text-sm text-neutral-600">
                Hasi&apos;s Home Made &middot; Period: {selectedMonthLabel}
              </p>
            </div>

            <table className="mt-6 w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-neutral-300 bg-neutral-100 text-left">
                  <th className="px-4 py-3 font-bold text-neutral-800">Metric</th>
                  <th className="px-4 py-3 text-right font-bold text-neutral-800">
                    Amount / Count
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                <tr>
                  <td className="px-4 py-3 font-medium text-neutral-800">
                    Total Orders ({selectedMonthLabel})
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-neutral-900">
                    {formatNumber(dashboard?.totalOrders ?? 0)}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-medium text-neutral-800">
                    Gross Sales
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-neutral-900">
                    {formatLKR(selectedSales)}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-medium text-neutral-800">
                    Monthly Expenses
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-neutral-900">
                    {formatLKR(selectedExpenses)}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-medium text-neutral-800">
                    Estimated Profit
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-neutral-900">
                    {formatLKR(estimatedProfit)}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-medium text-neutral-800">
                    Actual Profit Recorded
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-neutral-900">
                    {formatLKR(actualProfit)}
                  </td>
                </tr>
                <tr className="bg-neutral-50">
                  <td className="px-4 py-3 font-bold text-neutral-900">
                    Profit Difference
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-neutral-900">
                    {formatLKR(profit?.profitDifference ?? 0)}
                  </td>
                </tr>
              </tbody>
            </table>
          </>
        ) : (
          <>
            <div className="border-b-2 border-neutral-800 pb-3">
              <h2 className="text-xl font-bold text-neutral-900">
                Low-Stock Items Report
              </h2>
              <p className="mt-1 text-sm text-neutral-600">
                Hasi&apos;s Home Made &middot; Total Low-Stock Items: {totalLowStock}
              </p>
            </div>

            <table className="mt-6 w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-neutral-300 bg-neutral-100 text-left">
                  <th className="px-4 py-3 font-bold text-neutral-800">Ingredient</th>
                  <th className="px-4 py-3 font-bold text-neutral-800">Unit</th>
                  <th className="px-4 py-3 text-right font-bold text-neutral-800">
                    Current Stock
                  </th>
                  <th className="px-4 py-3 text-right font-bold text-neutral-800">
                    Reorder Level
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {stock
                  .filter((item) => item.isLowStock)
                  .map((item) => (
                    <tr key={item.ingredientId}>
                      <td className="px-4 py-3 font-medium text-neutral-800">
                        {item.ingredientName}
                      </td>
                      <td className="px-4 py-3 text-neutral-700">{item.unit}</td>
                      <td className="px-4 py-3 text-right font-semibold text-neutral-900">
                        {formatNumber(item.currentStock)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-neutral-900">
                        {formatNumber(item.reorderLevel)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </>
        )}
      </section>
    </main>
  );
}
