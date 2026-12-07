"use client";

import { useState } from "react";
import type { LowStockAlertItem } from "@/types/inventory";
import { formatLKR, formatQty } from "@/components/admin/inventory/formatters";

interface LowStockAlertsProps {
  alerts: LowStockAlertItem[];
  onLogPurchase?: (ingredientId: string) => void;
  compact?: boolean;
}

const MAX_VISIBLE_ALERTS = 3;

export default function LowStockAlerts({
  alerts,
  onLogPurchase,
  compact = false,
}: LowStockAlertsProps) {
  const [showAll, setShowAll] = useState(false);

  if (alerts.length === 0) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-secondary/30 bg-secondary-container/40 px-4 py-3 text-sm text-[#536647]">
        <span
          className="material-symbols-outlined text-[20px]"
          aria-hidden="true"
        >
          check_circle
        </span>
        <span className="font-bold">All ingredients are above reorder level.</span>
      </div>
    );
  }

  const hasMore = alerts.length > MAX_VISIBLE_ALERTS;
  const visibleAlerts = showAll ? alerts : alerts.slice(0, MAX_VISIBLE_ALERTS);

  return (
    <section className="rounded-xl border border-error/35 bg-error-container/35 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-error">
          <span
            className="material-symbols-outlined text-[20px]"
            aria-hidden="true"
          >
            warning
          </span>
          <h2 className="font-title text-base font-bold text-[#93000A]">
            Low-Stock Restock Alerts ({alerts.length})
          </h2>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-[#93000A]">
            Ingredients at or below reorder threshold
          </span>
          {hasMore && (
            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-full bg-error px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#93000A]"
            >
              <span>{showAll ? "Show Less" : `View All (${alerts.length})`}</span>
              <span
                className="material-symbols-outlined text-[18px]"
                aria-hidden="true"
              >
                {showAll ? "expand_less" : "expand_more"}
              </span>
            </button>
          )}
        </div>
      </div>

      <div
        className={`grid gap-3 ${
          compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2 xl:grid-cols-3"
        }`}
      >
        {visibleAlerts.map((alert) => {
          const isCritical = alert.alertLevel === "OUT_OF_STOCK";
          return (
            <div
              key={alert.ingredientId}
              className="flex flex-col justify-between gap-3 rounded-lg border border-outline-variant/50 bg-surface-container-lowest p-3.5 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-title text-sm font-bold text-on-surface">
                    {alert.ingredientName}
                  </p>
                  <p className="mt-0.5 text-xs text-on-surface-variant">
                    Available:{" "}
                    <span className="font-bold tabular-nums text-error">
                      {formatQty(alert.availableStock)} {alert.unit}
                    </span>{" "}
                    / Reorder: {formatQty(alert.reorderLevel)} {alert.unit}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    isCritical
                      ? "bg-error-container text-[#93000A]"
                      : "bg-surface-variant text-on-surface-variant"
                  }`}
                >
                  {isCritical ? "Critical Low" : "Low Stock"}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant/30 pt-2 text-xs text-on-surface-variant">
                <div className="min-w-0">
                  {alert.preferredSupplier ? (
                    <p className="truncate">
                      Supplier:{" "}
                      <span className="font-bold text-on-surface">
                        {alert.preferredSupplier}
                      </span>
                    </p>
                  ) : (
                    <p>
                      Last price: {formatLKR(alert.currentUnitPrice)} /{" "}
                      {alert.unit}
                    </p>
                  )}
                  {alert.alternativeSupplier && (
                    <p className="truncate text-[11px]">
                      Alt: {alert.alternativeSupplier}
                    </p>
                  )}
                </div>

                {onLogPurchase && (
                  <button
                    type="button"
                    onClick={() => onLogPurchase(alert.ingredientId)}
                    className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-xs font-bold text-white transition-colors hover:bg-primary-container"
                  >
                    <span
                      className="material-symbols-outlined text-[14px]"
                      aria-hidden="true"
                    >
                      add
                    </span>
                    Log Purchase
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
