
"use client";

import { useEffect, useState } from "react";
import {
  getDashboardStats,
  getMonthlySales,
  getMonthlyExpenses,
  getProfitReport,
  getStockReport,
} from "@/lib/api/finance";

const formatLKR = (amount: number) =>
  new Intl.NumberFormat("en-LK", {
    style: "currency",
    currency: "LKR",
    maximumFractionDigits: 2,
  }).format(amount);

type DashboardData = {
  totalOrders: number;
  pendingOrders: number;
  monthlySales: number;
  monthlyExpenses: number;
  actualProfit: number;
  lowStockCount: number;
};

const cards = [
  {
    key: "totalOrders",
    title: "Total Orders",
    icon: "shopping_bag",
    color: "text-primary",
    background: "bg-surface-container-low",
  },
  {
    key: "pendingOrders",
    title: "Pending Owner Review",
    icon: "pending_actions",
    color: "text-primary",
    background: "bg-surface-variant",
  },
  {
    key: "monthlySales",
    title: "Monthly Sales",
    icon: "trending_up",
    color: "text-secondary",
    background: "bg-secondary-container",
  },
  {
    key: "monthlyExpenses",
    title: "Monthly Expenses",
    icon: "receipt",
    color: "text-tertiary",
    background: "bg-surface-container-low",
  },
  {
    key: "actualProfit",
    title: "Recorded Actual Profit",
    icon: "account_balance_wallet",
    color: "text-secondary",
    background: "bg-secondary-container",
  },
  {
    key: "lowStockCount",
    title: "Low-Stock Alerts",
    icon: "warning",
    color: "text-error",
    background: "bg-error-container",
  },
] as const;

export default function DashboardStats() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let isMounted = true;

    const loadDashboard = async () => {
      try {
        const year = new Date().getFullYear();
        const currentMonth = new Date().getMonth() + 1;

        const [
          dashboard,
          sales,
          expenses,
          profit,
          stock,
        ] = await Promise.all([
         getDashboardStats(currentMonth, year),
         getMonthlySales(year),
         getMonthlyExpenses(year),
         getProfitReport(currentMonth, year),
         getStockReport(),
        ]);

        if (!isMounted) return;

        setData({
          totalOrders: dashboard.totalOrders,
          pendingOrders: dashboard.pendingOrders,
          monthlySales:
            sales.find((item) => item.month === currentMonth)?.sales ?? 0,
          monthlyExpenses:
            expenses.find((item) => item.month === currentMonth)?.expenses ?? 0,
          actualProfit: profit.totalActualProfit,
          lowStockCount: stock.filter((item) => item.isLowStock).length,
        });
      } catch (err) {
        console.error("Dashboard loading error:", err);

        if (isMounted) {
          setError("Unable to load dashboard statistics. Please try again.");
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadDashboard();

    return () => {
      isMounted = false;
    };
  }, []);

  const getValue = (key: (typeof cards)[number]["key"]) => {
    if (!data) return "—";

    switch (key) {
      case "totalOrders":
        return data.totalOrders.toLocaleString();
      case "pendingOrders":
        return data.pendingOrders.toLocaleString();
      case "monthlySales":
        return formatLKR(data.monthlySales);
      case "monthlyExpenses":
        return formatLKR(data.monthlyExpenses);
      case "actualProfit":
        return formatLKR(data.actualProfit);
      case "lowStockCount":
        return `${data.lowStockCount} Items`;
    }
  };

  return (
    <section>
      {error && (
        <p
          role="alert"
          className="mb-4 rounded-lg border border-error/30 bg-error-container p-3 text-sm text-on-error-container"
        >
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => (
          <article
            key={card.key}
            className="flex items-start justify-between gap-4 rounded-lg border border-outline-variant/40 bg-surface-container-lowest p-6 shadow-sm"
          >
            <div className="flex min-w-0 flex-col gap-2">
              <span className="text-xs font-bold text-on-surface-variant">
                {card.title}
              </span>

              <span className="break-words font-headline text-3xl font-bold tabular-nums text-on-surface">
                {loading ? "Loading..." : getValue(card.key)}
              </span>

              {card.key === "actualProfit" && (
                <span className="text-xs text-on-surface-variant">
                  Orders with actual profit recorded
                </span>
              )}

              {card.key === "monthlySales" && (
                <span className="text-xs text-on-surface-variant">
                  Current month
                </span>
              )}

              {card.key === "monthlyExpenses" && (
                <span className="text-xs text-on-surface-variant">
                  Current month
                </span>
              )}
            </div>

            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${card.background} ${card.color}`}
              aria-hidden="true"
            >
              <span className="material-symbols-outlined text-xl">
                {card.icon}
              </span>
            </span>
          </article>
        ))}
      </div>
    </section>
  );
}
