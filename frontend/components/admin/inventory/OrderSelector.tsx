"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatLKR } from "@/components/admin/inventory/formatters";
import type { InventoryOrderOption } from "@/types/inventory";

interface OrderSelectorProps {
  orders: InventoryOrderOption[];
  loading?: boolean;
  value: string;
  onChange: (orderId: string) => void;
  onSelectOrder?: (order: InventoryOrderOption) => void;
  preferredStatuses?: string[];
  placeholder?: string;
  required?: boolean;
}

const STATUS_BADGE_CLASSES: Record<string, string> = {
  PENDING_REVIEW: "bg-surface-container text-on-surface-variant",
  QUOTED: "bg-tertiary/15 text-tertiary",
  CONFIRMED: "bg-secondary-container text-[#536647]",
  IN_PREPARATION: "bg-primary/15 text-primary",
  READY_FOR_DELIVERY: "bg-secondary-container/70 text-[#536647]",
  OUT_FOR_DELIVERY: "bg-surface-variant text-on-surface-variant",
  DELIVERED: "bg-secondary-container text-[#536647]",
  CANCELLED: "bg-error-container text-[#93000A]",
};

const formatOrderLabel = (order: InventoryOrderOption) =>
  `#${order.orderNumber} · ${order.customerName} (${order.status.replace(/_/g, " ")})`;

export default function OrderSelector({
  orders,
  loading = false,
  value,
  onChange,
  onSelectOrder,
  preferredStatuses = [],
  placeholder = "Search by order #, customer, or paste Order ID...",
  required = false,
}: OrderSelectorProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleMouseDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleMouseDown);
    return () => document.removeEventListener("mousedown", handleMouseDown);
  }, []);

  const selectedOrder = useMemo(
    () => orders.find((order) => order.id === value) ?? null,
    [orders, value],
  );

  const sortedOrders = useMemo(() => {
    const preferred = new Set(preferredStatuses);
    return [...orders].sort((a, b) => {
      const aPreferred = preferred.has(a.status) ? 0 : 1;
      const bPreferred = preferred.has(b.status) ? 0 : 1;
      if (aPreferred !== bPreferred) return aPreferred - bPreferred;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [orders, preferredStatuses]);

  const filteredOrders = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return sortedOrders;
    return sortedOrders.filter(
      (order) =>
        order.orderNumber.toLowerCase().includes(query) ||
        order.customerName.toLowerCase().includes(query) ||
        order.status.toLowerCase().includes(query) ||
        order.orderType.toLowerCase().includes(query) ||
        order.id.toLowerCase().includes(query),
    );
  }, [sortedOrders, searchQuery]);

  const inputValue = dropdownOpen
    ? searchQuery
    : selectedOrder
      ? formatOrderLabel(selectedOrder)
      : value;

  return (
    <div ref={containerRef} className="relative">
      <input
        type="text"
        value={inputValue}
        required={required}
        onFocus={() => {
          setSearchQuery("");
          setDropdownOpen(true);
        }}
        onChange={(e) => {
          const next = e.target.value;
          setSearchQuery(next);
          onChange(next);
          setDropdownOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setDropdownOpen(false);
          }
        }}
        placeholder={loading ? "Loading orders..." : placeholder}
        className="w-full rounded-lg border border-outline-variant bg-surface py-2 pl-3.5 pr-14 text-xs text-on-surface focus:border-primary focus:outline-none"
      />

      <div className="absolute inset-y-0 right-1.5 flex items-center gap-0.5">
        {(value || searchQuery) && (
          <button
            type="button"
            aria-label="Clear selected order"
            onClick={() => {
              setSearchQuery("");
              onChange("");
              setDropdownOpen(true);
            }}
            className="rounded p-1 text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        )}
        <button
          type="button"
          aria-label="Toggle order dropdown"
          onClick={() => {
            if (!dropdownOpen) {
              setSearchQuery("");
            }
            setDropdownOpen((prev) => !prev);
          }}
          className="rounded p-1 text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
        >
          <span className="material-symbols-outlined text-[18px]">
            {dropdownOpen ? "expand_less" : "expand_more"}
          </span>
        </button>
      </div>

      {dropdownOpen && (
        <div className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-outline-variant bg-surface-container-lowest py-1 shadow-lg">
          {loading ? (
            <p className="px-3 py-2 text-xs text-on-surface-variant">
              Loading orders...
            </p>
          ) : filteredOrders.length === 0 ? (
            <p className="px-3 py-2 text-xs text-on-surface-variant">
              No matching orders found. You can still paste an Order ID.
            </p>
          ) : (
            filteredOrders.map((order) => {
              const isSelected = order.id === value;
              const badgeClass =
                STATUS_BADGE_CLASSES[order.status] ??
                "bg-surface-container text-on-surface-variant";
              return (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    onChange(order.id);
                    onSelectOrder?.(order);
                    setDropdownOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-surface-container ${
                    isSelected ? "bg-primary/10" : ""
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold text-on-surface">
                      #{order.orderNumber} · {order.customerName}
                    </p>
                    <p className="text-[11px] text-on-surface-variant">
                      {order.orderType} · {formatLKR(Number(order.totalAmount))}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeClass}`}
                  >
                    {order.status.replace(/_/g, " ")}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
