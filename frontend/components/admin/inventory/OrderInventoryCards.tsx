"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  formatDate,
  formatLKR,
  formatQty,
} from "@/components/admin/inventory/formatters";
import type { OrderInventoryCard } from "@/types/inventory";

interface OrderInventoryCardsProps {
  orders: OrderInventoryCard[];
  loading?: boolean;
  onRefresh?: () => void;
}

type CardFilter = "all" | "DEDUCTED" | "RESERVED" | "NOT_TRACKED";

const INVENTORY_BADGE_MAP: Record<
  OrderInventoryCard["inventoryStatus"],
  { label: string; className: string }
> = {
  DEDUCTED: {
    label: "Deducted",
    className: "bg-secondary-container text-[#536647]",
  },
  RESERVED: {
    label: "Reserved",
    className: "bg-primary/15 text-primary",
  },
  NOT_TRACKED: {
    label: "Not Deducted",
    className: "bg-error-container text-[#93000A]",
  },
};

export default function OrderInventoryCards({
  orders,
  loading = false,
  onRefresh,
}: OrderInventoryCardsProps) {
  const [filter, setFilter] = useState<CardFilter>("all");
  const [query, setQuery] = useState("");

  const counts = useMemo(() => {
    let deducted = 0;
    let reserved = 0;
    let notTracked = 0;
    for (const order of orders) {
      if (order.inventoryStatus === "DEDUCTED") deducted += 1;
      else if (order.inventoryStatus === "RESERVED") reserved += 1;
      else notTracked += 1;
    }
    return {
      all: orders.length,
      DEDUCTED: deducted,
      RESERVED: reserved,
      NOT_TRACKED: notTracked,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((order) => {
      if (filter !== "all" && order.inventoryStatus !== filter) {
        return false;
      }
      if (!q) return true;
      return (
        order.orderNumber.toLowerCase().includes(q) ||
        order.orderId.toLowerCase().includes(q) ||
        order.customerName.toLowerCase().includes(q) ||
        order.items.some((item) => item.itemName.toLowerCase().includes(q)) ||
        order.ingredients.some((ing) =>
          ing.ingredientName.toLowerCase().includes(q),
        )
      );
    });
  }, [orders, filter, query]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: `All Orders (${counts.all})` },
              { id: "DEDUCTED", label: `Deducted (${counts.DEDUCTED})` },
              { id: "RESERVED", label: `Reserved (${counts.RESERVED})` },
              { id: "NOT_TRACKED", label: `Not Deducted (${counts.NOT_TRACKED})` },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilter(pill.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                filter === pill.id
                  ? "bg-primary text-white"
                  : "border border-outline-variant/60 bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container"
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-64 max-w-full">
            <span className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-on-surface-variant">
              search
            </span>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search order, item, ingredient..."
              className="w-full rounded-full border border-outline-variant bg-surface-container-lowest py-2 pl-9 pr-4 text-xs text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1 rounded-full border border-outline-variant bg-surface-container-low px-3.5 py-2 text-xs font-bold text-primary hover:bg-surface-container"
            >
              <span className="material-symbols-outlined text-[16px]">
                refresh
              </span>
              Refresh
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-52 animate-pulse rounded-xl border border-outline-variant/40 bg-surface-container-low"
            />
          ))}
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-10 text-center">
          <p className="font-headline text-lg font-bold text-on-surface">
            No matching confirmed or tracked orders
          </p>
          <p className="mt-1 text-xs text-on-surface-variant">
            Confirm an order or reserve ingredients for an order to view its
            deducted ingredient cards here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredOrders.map((order) => {
            const invBadge = INVENTORY_BADGE_MAP[order.inventoryStatus];
            return (
              <Link
                key={order.orderId}
                href={`/admin/inventory/orders/${encodeURIComponent(order.orderId)}`}
                className="group flex flex-col justify-between rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5 shadow-xs transition-all hover:border-primary hover:shadow-md"
              >
                <div className="space-y-3">
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-admin-mono text-xs font-bold text-primary">
                        #{order.orderNumber}
                      </p>
                      <h3 className="truncate font-headline text-lg font-bold text-on-surface">
                        {order.customerName}
                      </h3>
                      <p className="text-[11px] text-on-surface-variant">
                        {order.orderType} · {order.status.replace(/_/g, " ")}
                        {order.deliveryDate
                          ? ` · Due ${formatDate(order.deliveryDate)}`
                          : ""}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${invBadge.className}`}
                    >
                      {invBadge.label}
                    </span>
                  </div>

                  {/* Ordered Items */}
                  <div className="rounded-lg bg-surface-container-low px-3 py-2 text-xs">
                    <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">
                      Ordered Items
                    </p>
                    {order.items.length === 0 ? (
                      <p className="text-on-surface-variant">
                        Custom Order / No line items
                      </p>
                    ) : (
                      <div className="space-y-0.5">
                        {order.items.map((item) => (
                          <p
                            key={item.id}
                            className="truncate font-semibold text-on-surface"
                          >
                            {item.quantity} × {item.itemName}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* All Deducted / Needed Ingredients */}
                  <div>
                    <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">
                      All Ingredients ({order.ingredients.length})
                    </p>
                    {order.ingredients.length === 0 ? (
                      <p className="text-xs italic text-on-surface-variant">
                        No recipe or ingredient usage linked yet.
                      </p>
                    ) : (
                      <ul className="space-y-1 text-xs">
                        {order.ingredients.map((ing) => {
                          const displayQty =
                            ing.deductedQuantity > 0
                              ? ing.deductedQuantity
                              : ing.reservedQuantity > 0
                                ? ing.reservedQuantity
                                : ing.requiredQuantity;

                          return (
                            <li
                              key={ing.ingredientId}
                              className="flex items-center justify-between gap-2 rounded-md border border-outline-variant/30 bg-surface px-2.5 py-1.5"
                            >
                              <span className="truncate font-medium text-on-surface">
                                {ing.ingredientName}
                              </span>
                              <span className="shrink-0 font-bold tabular-nums text-on-surface">
                                {formatQty(displayQty)} {ing.unit}{" "}
                                <span
                                  className={`ml-1 text-[10px] font-bold ${
                                    ing.isDeducted
                                      ? "text-[#536647]"
                                      : ing.reservedQuantity > 0
                                        ? "text-primary"
                                        : "text-[#93000A]"
                                  }`}
                                >
                                  {ing.isDeducted
                                    ? "(Deducted)"
                                    : ing.reservedQuantity > 0
                                      ? "(Reserved)"
                                      : "(Pending)"}
                                </span>
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>

                {/* Card Footer */}
                <div className="mt-4 flex items-center justify-between border-t border-outline-variant/40 pt-3 text-xs">
                  <div>
                    <span className="text-on-surface-variant">FIFO Cost: </span>
                    <span className="font-bold tabular-nums text-on-surface">
                      {formatLKR(order.totalIngredientCost)}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 font-bold text-primary transition-transform group-hover:translate-x-0.5">
                    Details
                    <span className="material-symbols-outlined text-[16px]">
                      arrow_forward
                    </span>
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
