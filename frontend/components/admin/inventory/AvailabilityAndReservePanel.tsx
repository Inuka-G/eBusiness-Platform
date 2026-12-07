"use client";

import { useState } from "react";
import { ApiError } from "@/lib/api/client";
import {
  checkStockAvailability,
  getOrderReservations,
  reserveStockForOrder,
} from "@/lib/api/inventory";
import type {
  AvailabilityCheckResponse,
  IngredientSummary,
  OrderReservationsResponse,
  ReserveOrderStockResponse,
} from "@/types/inventory";
import {
  formatBatchCode,
  formatDate,
  formatLKR,
  formatQty,
} from "@/components/admin/inventory/formatters";

interface AvailabilityAndReservePanelProps {
  ingredients: IngredientSummary[];
  onReserved: (response: ReserveOrderStockResponse) => void;
}

interface DraftRow {
  key: number;
  ingredientId: string;
  quantity: string;
}

export default function AvailabilityAndReservePanel({
  ingredients,
  onReserved,
}: AvailabilityAndReservePanelProps) {
  const [checkMode, setCheckMode] = useState<"items" | "product">("items");
  const [rows, setRows] = useState<DraftRow[]>([
    { key: 1, ingredientId: ingredients[0]?.id ?? "", quantity: "1" },
  ]);
  const [productId, setProductId] = useState("");
  const [productQty, setProductQty] = useState("1");

  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState("");
  const [availability, setAvailability] =
    useState<AvailabilityCheckResponse | null>(null);

  const [reserveOrderId, setReserveOrderId] = useState("");
  const [useCheckedItemsForReserve, setUseCheckedItemsForReserve] =
    useState(true);
  const [reserveNotes, setReserveNotes] = useState("");
  const [reserving, setReserving] = useState(false);
  const [reserveError, setReserveError] = useState("");
  const [reserveResult, setReserveResult] =
    useState<ReserveOrderStockResponse | null>(null);

  const [lookupOrderId, setLookupOrderId] = useState("");
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState("");
  const [orderReservations, setOrderReservations] =
    useState<OrderReservationsResponse | null>(null);

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      {
        key: Date.now(),
        ingredientId: ingredients[0]?.id ?? "",
        quantity: "1",
      },
    ]);
  };

  const removeRow = (key: number) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.key !== key) : prev));
  };

  const buildValidItemsPayload = () => {
    const valid: Array<{ ingredientId: string; quantity: number }> = [];
    for (const row of rows) {
      const qty = Number(row.quantity);
      if (!row.ingredientId || !Number.isFinite(qty) || qty <= 0) {
        return null;
      }
      valid.push({ ingredientId: row.ingredientId, quantity: qty });
    }
    return valid;
  };

  const handleCheckAvailability = async (event: React.FormEvent) => {
    event.preventDefault();
    setCheckError("");
    setAvailability(null);

    if (checkMode === "items") {
      const items = buildValidItemsPayload();
      if (!items || items.length === 0) {
        setCheckError(
          "Select an ingredient and enter a positive quantity for every row.",
        );
        return;
      }

      setChecking(true);
      try {
        const res = await checkStockAvailability({ items });
        setAvailability(res);
      } catch (err) {
        setCheckError(
          err instanceof ApiError
            ? err.message
            : "Failed to check availability.",
        );
      } finally {
        setChecking(false);
      }
      return;
    }

    const trimmedProductId = productId.trim();
    const parsedProductQty = Number(productQty);
    if (!trimmedProductId) {
      setCheckError("Enter a Product ID.");
      return;
    }
    if (!Number.isInteger(parsedProductQty) || parsedProductQty <= 0) {
      setCheckError("Product quantity must be a positive whole number.");
      return;
    }

    setChecking(true);
    try {
      const res = await checkStockAvailability({
        productId: trimmedProductId,
        productQuantity: parsedProductQty,
      });
      setAvailability(res);
    } catch (err) {
      setCheckError(
        err instanceof ApiError
          ? err.message
          : "Failed to check product recipe availability.",
      );
    } finally {
      setChecking(false);
    }
  };

  const handleReserveOrder = async (event: React.FormEvent) => {
    event.preventDefault();
    setReserveError("");
    setReserveResult(null);

    const trimmedOrderId = reserveOrderId.trim();
    if (!trimmedOrderId) {
      setReserveError("Confirmed Order ID is required.");
      return;
    }

    let itemsPayload: Array<{ ingredientId: string; quantity: number }> | undefined;
    if (useCheckedItemsForReserve && checkMode === "items") {
      const parsed = buildValidItemsPayload();
      if (!parsed || parsed.length === 0) {
        setReserveError(
          "Enter valid ingredient rows above, or uncheck 'Use ingredient list above' to reserve from the order's recipe/quotation.",
        );
        return;
      }
      itemsPayload = parsed;
    }

    setReserving(true);
    try {
      const res = await reserveStockForOrder({
        orderId: trimmedOrderId,
        ...(itemsPayload ? { items: itemsPayload } : {}),
        notes: reserveNotes.trim() || null,
      });
      setReserveResult(res);
      onReserved(res);
    } catch (err) {
      setReserveError(
        err instanceof ApiError
          ? err.message
          : "Failed to reserve stock for order.",
      );
    } finally {
      setReserving(false);
    }
  };

  const handleLookupReservations = async (event: React.FormEvent) => {
    event.preventDefault();
    setLookupError("");
    setOrderReservations(null);

    const trimmed = lookupOrderId.trim();
    if (!trimmed) {
      setLookupError("Enter an Order ID to inspect.");
      return;
    }

    setLookingUp(true);
    try {
      const res = await getOrderReservations(trimmed);
      setOrderReservations(res);
    } catch (err) {
      setLookupError(
        err instanceof ApiError
          ? err.message
          : "Failed to load order reservations.",
      );
    } finally {
      setLookingUp(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      {/* Left: FIFO Availability & Cost Estimator */}
      <section className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-headline text-xl font-bold text-on-surface">
              FIFO Availability &amp; Cost Estimator
            </h2>
            <p className="text-xs text-on-surface-variant">
              Preview shortages and exact oldest-batch-first ingredient cost
              before confirming an order or quotation.
            </p>
          </div>

          <div className="flex rounded-full bg-surface-container-low p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setCheckMode("items")}
              className={`rounded-full px-3 py-1 transition-colors ${
                checkMode === "items"
                  ? "bg-primary text-white"
                  : "text-on-surface-variant"
              }`}
            >
              Ingredient List
            </button>
            <button
              type="button"
              onClick={() => setCheckMode("product")}
              className={`rounded-full px-3 py-1 transition-colors ${
                checkMode === "product"
                  ? "bg-primary text-white"
                  : "text-on-surface-variant"
              }`}
            >
              Product Recipe
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => void handleCheckAvailability(e)}
          className="space-y-4"
        >
          {checkError && (
            <div className="rounded-lg border border-error/40 bg-error-container px-3.5 py-2 text-xs font-bold text-[#93000A]">
              {checkError}
            </div>
          )}

          {checkMode === "items" ? (
            <div className="space-y-2">
              {rows.map((row) => (
                <div key={row.key} className="flex items-center gap-2">
                  <select
                    value={row.ingredientId}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((item) =>
                          item.key === row.key
                            ? { ...item, ingredientId: e.target.value }
                            : item,
                        ),
                      )
                    }
                    className="min-w-0 flex-1 rounded-lg border border-outline-variant bg-surface px-3 py-2 text-xs text-on-surface"
                  >
                    {ingredients.map((ing) => (
                      <option key={ing.id} value={ing.id}>
                        {ing.name} ({formatQty(ing.availableStock)} {ing.unit}{" "}
                        avail.)
                      </option>
                    ))}
                  </select>

                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    value={row.quantity}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((item) =>
                          item.key === row.key
                            ? { ...item, quantity: e.target.value }
                            : item,
                        ),
                      )
                    }
                    className="w-28 rounded-lg border border-outline-variant bg-surface px-3 py-2 text-right text-xs tabular-nums text-on-surface"
                  />

                  <button
                    type="button"
                    onClick={() => removeRow(row.key)}
                    disabled={rows.length === 1}
                    aria-label="Remove ingredient row"
                    className="rounded-full p-1.5 text-on-surface-variant hover:bg-error-container hover:text-[#93000A] disabled:opacity-40"
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      delete
                    </span>
                  </button>
                </div>
              ))}

              <button
                type="button"
                onClick={addRow}
                className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
              >
                <span className="material-symbols-outlined text-[16px]">
                  add
                </span>
                Add Ingredient Row
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                  Product ID *
                </label>
                <input
                  type="text"
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  placeholder="Paste Product ID"
                  className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 font-admin-mono text-xs text-on-surface"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                  Order Qty *
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={productQty}
                  onChange={(e) => setProductQty(e.target.value)}
                  className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-xs tabular-nums text-on-surface"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={checking || (checkMode === "items" && ingredients.length === 0)}
            className="rounded-full bg-primary px-5 py-2 text-xs font-bold text-white hover:bg-primary-container disabled:opacity-60"
          >
            {checking ? "Calculating FIFO..." : "Preview Availability & FIFO Cost"}
          </button>
        </form>

        {availability && (
          <div className="mt-5 space-y-3 border-t border-outline-variant/40 pt-4">
            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3 text-xs font-bold ${
                availability.isAllSufficient
                  ? "bg-secondary-container/60 text-[#536647]"
                  : "bg-error-container/70 text-[#93000A]"
              }`}
            >
              <span>
                {availability.isAllSufficient
                  ? "All required ingredients are available."
                  : `${availability.shortages.length} ingredient(s) short of required stock.`}
              </span>
              <span className="font-headline text-lg font-bold tabular-nums">
                Est. FIFO Cost: {formatLKR(availability.totalEstimatedFifoCost)}
              </span>
            </div>

            <div className="space-y-2">
              {availability.items.map((item) => (
                <div
                  key={item.ingredientId}
                  className="rounded-lg border border-outline-variant/40 bg-surface-container-low p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-on-surface">
                      {item.ingredientName} ({formatQty(item.requiredQuantity)}{" "}
                      {item.unit})
                    </span>
                    <span
                      className={`font-bold tabular-nums ${
                        item.isSufficient ? "text-[#536647]" : "text-error"
                      }`}
                    >
                      {item.isSufficient
                        ? formatLKR(item.estimatedFifoCost)
                        : `Short by ${formatQty(item.shortfall)} ${item.unit}`}
                    </span>
                  </div>

                  {item.allocations.length > 0 && (
                    <div className="mt-1.5 space-y-0.5 text-[11px] text-on-surface-variant">
                      {item.allocations.map((alloc) => (
                        <p key={alloc.stockPurchaseId}>
                          • {formatBatchCode(alloc.stockPurchaseId, alloc.purchaseDate)}:{" "}
                          {formatQty(alloc.quantityAllocated)} {item.unit} ×{" "}
                          {formatLKR(alloc.unitPrice)} ={" "}
                          {formatLKR(alloc.lineCost)}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Right: Reserve for Confirmed Order & Inspect Reservations */}
      <div className="space-y-6">
        <section className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-5 shadow-xs">
          <h2 className="font-headline text-xl font-bold text-on-surface">
            Reserve Stock for Confirmed Order
          </h2>
          <p className="mt-0.5 text-xs text-on-surface-variant">
            Locks oldest FIFO batches when an order is confirmed (unconfirmed
            custom quotations are blocked automatically).
          </p>

          <form
            onSubmit={(e) => void handleReserveOrder(e)}
            className="mt-4 space-y-3"
          >
            {reserveError && (
              <div className="rounded-lg border border-error/40 bg-error-container px-3.5 py-2 text-xs font-bold text-[#93000A]">
                {reserveError}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                Confirmed Order ID *
              </label>
              <input
                type="text"
                value={reserveOrderId}
                onChange={(e) => setReserveOrderId(e.target.value)}
                placeholder="Paste confirmed Order ID"
                className="w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 font-admin-mono text-xs text-on-surface"
                required
              />
            </div>

            {checkMode === "items" && (
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-on-surface-variant">
                <input
                  type="checkbox"
                  checked={useCheckedItemsForReserve}
                  onChange={(e) =>
                    setUseCheckedItemsForReserve(e.target.checked)
                  }
                  className="rounded border-outline-variant text-primary focus:ring-primary"
                />
                Use ingredient list from estimator (uncheck to auto-load from
                order recipe/quotation)
              </label>
            )}

            <div>
              <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                Reservation Notes (Optional)
              </label>
              <input
                type="text"
                value={reserveNotes}
                onChange={(e) => setReserveNotes(e.target.value)}
                placeholder="e.g. Weekend birthday cake batch"
                className="w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-xs text-on-surface"
              />
            </div>

            <button
              type="submit"
              disabled={reserving}
              className="rounded-full bg-primary px-5 py-2 text-xs font-bold text-white hover:bg-primary-container disabled:opacity-60"
            >
              {reserving ? "Reserving..." : "Reserve Stock (FIFO)"}
            </button>
          </form>

          {reserveResult && (
            <div className="mt-4 rounded-xl border border-secondary/40 bg-secondary-container/40 p-3 text-xs text-[#536647]">
              <p className="font-bold">
                Reserved Order #{reserveResult.orderNumber} — Est. FIFO Cost:{" "}
                {formatLKR(reserveResult.totalEstimatedFifoCost)}
              </p>
              {reserveResult.reservedItems.map((item) => (
                <p key={item.ingredientId}>
                  • {item.ingredientName}: {formatQty(item.reservedQuantity)}{" "}
                  {item.unit} across {item.allocations.length} batch(es)
                </p>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-5 shadow-xs">
          <h2 className="font-headline text-xl font-bold text-on-surface">
            Inspect Order Reservations
          </h2>
          <p className="mt-0.5 text-xs text-on-surface-variant">
            Check which FIFO batches are reserved or deducted for any order.
          </p>

          <form
            onSubmit={(e) => void handleLookupReservations(e)}
            className="mt-3 flex gap-2"
          >
            <input
              type="text"
              value={lookupOrderId}
              onChange={(e) => setLookupOrderId(e.target.value)}
              placeholder="Paste Order ID"
              className="min-w-0 flex-1 rounded-lg border border-outline-variant bg-surface px-3.5 py-2 font-admin-mono text-xs text-on-surface"
            />
            <button
              type="submit"
              disabled={lookingUp}
              className="rounded-full border border-outline-variant bg-surface-container-low px-4 py-2 text-xs font-bold text-primary hover:bg-surface-container"
            >
              {lookingUp ? "Loading..." : "Inspect"}
            </button>
          </form>

          {lookupError && (
            <div className="mt-3 rounded-lg border border-error/40 bg-error-container px-3.5 py-2 text-xs font-bold text-[#93000A]">
              {lookupError}
            </div>
          )}

          {orderReservations && (
            <div className="mt-4 space-y-2">
              <p className="text-xs font-bold text-on-surface">
                Order #{orderReservations.orderNumber} (
                {orderReservations.orderStatus})
              </p>
              {orderReservations.usages.length === 0 ? (
                <p className="text-xs text-on-surface-variant">
                  No ingredient reservations recorded on this order yet.
                </p>
              ) : (
                orderReservations.usages.map((usage) => (
                  <div
                    key={usage.id}
                    className="rounded-lg border border-outline-variant/40 bg-surface-container-low p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-on-surface">
                        {usage.ingredientName}
                      </span>
                      <span className="font-bold text-primary">
                        {usage.isDeducted ? "Deducted" : "Reserved"}:{" "}
                        {formatQty(
                          usage.actualQuantity ?? usage.reservedQuantity,
                        )}{" "}
                        {usage.unit}
                      </span>
                    </div>
                    <div className="mt-1 space-y-0.5 text-[11px] text-on-surface-variant">
                      {usage.batchReservations.map((res) => (
                        <p key={res.id}>
                          • {formatBatchCode(res.stockPurchaseId, res.purchaseDate)}{" "}
                          ({formatDate(res.purchaseDate)}): reserved{" "}
                          {formatQty(res.quantityReserved)} {usage.unit}
                          {res.quantityUsed !== null
                            ? `, used ${formatQty(res.quantityUsed)}`
                            : ""}{" "}
                          · {res.status}
                        </p>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
