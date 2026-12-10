"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  formatBatchCode,
  formatDate,
  formatDateTime,
  formatLKR,
  formatQty,
} from "@/components/admin/inventory/formatters";
import { ApiError } from "@/lib/api/client";
import {
  deductActualUsageForOrder,
  getOrderInventoryDetail,
} from "@/lib/api/inventory";
import type { OrderInventoryDetailResponse } from "@/types/inventory";

interface OrderInventoryDetailClientProps {
  orderId: string;
}

const buildInitialQtyInputs = (
  data: OrderInventoryDetailResponse,
): Record<string, string> => {
  const inputs: Record<string, string> = {};
  const reqMap = new Map(
    data.requiredIngredients.map((item) => [item.ingredientId, item]),
  );

  for (const usage of data.usages) {
    if (!usage.isDeducted) {
      const req = reqMap.get(usage.ingredientId);
      inputs[usage.ingredientId] = String(
        req?.requiredQuantity ?? usage.reservedQuantity,
      );
    }
  }

  for (const req of data.requiredIngredients) {
    if (!(req.ingredientId in inputs)) {
      const alreadyDeducted = data.usages.some(
        (u) => u.ingredientId === req.ingredientId && u.isDeducted,
      );
      if (!alreadyDeducted) {
        inputs[req.ingredientId] = String(req.requiredQuantity);
      }
    }
  }

  return inputs;
};

export default function OrderInventoryDetailClient({
  orderId,
}: OrderInventoryDetailClientProps) {
  const [detail, setDetail] = useState<OrderInventoryDetailResponse | null>(
    null,
  );
  const [actualQtyInputs, setActualQtyInputs] = useState<
    Record<string, string>
  >({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [deducting, setDeducting] = useState(false);

  const fetchDetail = useCallback(async () => {
    const data = await getOrderInventoryDetail(orderId);
    setDetail(data);
    setActualQtyInputs(buildInitialQtyInputs(data));
  }, [orderId]);

  useEffect(() => {
    let mounted = true;

    getOrderInventoryDetail(orderId)
      .then((data) => {
        if (!mounted) return;
        setDetail(data);
        setActualQtyInputs(buildInitialQtyInputs(data));
        setError("");
      })
      .catch((err) => {
        if (!mounted) return;
        setError(
          err instanceof ApiError
            ? err.message
            : "Failed to load order inventory details.",
        );
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [orderId]);

  const handleDeductNow = async () => {
    if (!detail || deducting) return;

    const usageMap = new Map(
      detail.usages.map((u) => [u.ingredientId, u]),
    );
    const reqMap = new Map(
      detail.requiredIngredients.map((r) => [r.ingredientId, r]),
    );
    const allIds = Array.from(
      new Set([...reqMap.keys(), ...usageMap.keys()]),
    );

    const itemsPayload: Array<{ ingredientId: string; actualQuantity: number }> =
      [];

    for (const ingredientId of allIds) {
      const usage = usageMap.get(ingredientId);
      if (usage?.isDeducted) continue;

      const req = reqMap.get(ingredientId);
      const rawValue =
        actualQtyInputs[ingredientId] ??
        String(req?.requiredQuantity ?? usage?.reservedQuantity ?? 0);
      const parsed = Number(rawValue);
      const label = usage?.ingredientName ?? req?.ingredientName ?? ingredientId;

      if (!Number.isFinite(parsed) || parsed < 0) {
        setError(`Quantity for '${label}' must be 0 or greater.`);
        return;
      }

      itemsPayload.push({
        ingredientId,
        actualQuantity: parsed,
      });
    }

    if (itemsPayload.length === 0) return;

    setDeducting(true);
    setError("");
    setToast("");
    try {
      const res = await deductActualUsageForOrder(detail.order.id, {
        items: itemsPayload,
        notes: `Manual FIFO deduction from Order #${detail.order.orderNumber} inventory view`,
      });
      await fetchDetail();
      setToast(
        `Deducted ${res.deductedItems.length} ingredient(s) from FIFO batches (Actual cost: ${formatLKR(res.totalActualIngredientCost)}).`,
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to deduct ingredients for this order.",
      );
    } finally {
      setDeducting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen p-6 lg:p-8">
        <div className="mx-auto max-w-6xl space-y-4">
          <div className="h-10 w-56 animate-pulse rounded-lg bg-surface-container-low" />
          <div className="h-32 animate-pulse rounded-xl bg-surface-container-low" />
          <div className="h-64 animate-pulse rounded-xl bg-surface-container-low" />
        </div>
      </div>
    );
  }

  if (error && !detail) {
    return (
      <div className="min-h-screen p-6 lg:p-8">
        <div className="mx-auto max-w-4xl space-y-4">
          <Link
            href="/admin/inventory"
            className="inline-flex items-center gap-1 text-sm font-bold text-primary hover:underline"
          >
            <span className="material-symbols-outlined text-[18px]">
              arrow_back
            </span>
            Back to Inventory
          </Link>
          <div className="rounded-xl border border-error/40 bg-error-container p-6 text-sm font-bold text-[#93000A]">
            {error}
          </div>
        </div>
      </div>
    );
  }

  if (!detail) return null;

  const { order, items, requiredIngredients, usages, movements } = detail;

  const usageByIngredientId = new Map(
    usages.map((u) => [u.ingredientId, u]),
  );
  const reqByIngredientId = new Map(
    requiredIngredients.map((r) => [r.ingredientId, r]),
  );
  const allIngredientIds = Array.from(
    new Set([...reqByIngredientId.keys(), ...usageByIngredientId.keys()]),
  );

  const hasPendingDeduction =
    order.status !== "CANCELLED" &&
    allIngredientIds.some((id) => !usageByIngredientId.get(id)?.isDeducted);

  const effectiveIngredientCost =
    order.actualCost !== null ? order.actualCost : order.estimatedCost;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-4 border-b border-outline-variant/50 bg-surface px-4 py-3 lg:px-8">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/inventory"
            className="inline-flex items-center gap-1 rounded-full border border-outline-variant bg-surface-container-lowest px-3.5 py-1.5 text-xs font-bold text-primary hover:bg-surface-container"
          >
            <span className="material-symbols-outlined text-[16px]">
              arrow_back
            </span>
            Inventory
          </Link>
          <div>
            <h1 className="font-headline text-xl font-bold text-on-surface">
              Order #{order.orderNumber} — Ingredients &amp; FIFO Breakdown
            </h1>
            <p className="font-admin-mono text-[11px] text-on-surface-variant">
              Order ID: {order.id}
            </p>
          </div>
        </div>

        {hasPendingDeduction && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleDeductNow()}
              disabled={deducting}
              className="inline-flex items-center gap-1 rounded-full bg-primary px-4 py-2 text-xs font-bold text-white hover:bg-primary-container disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[16px]">
                inventory
              </span>
              {deducting
                ? "Deducting..."
                : "Deduct All Ingredients Now (FIFO)"}
            </button>
          </div>
        )}
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 sm:p-6 lg:p-8">
        {toast && (
          <div className="rounded-xl border border-secondary/40 bg-secondary-container/60 px-4 py-3 text-sm font-bold text-[#536647]">
            {toast}
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-error/40 bg-error-container px-4 py-3 text-sm font-bold text-[#93000A]">
            {error}
          </div>
        )}

        {/* Order Meta & Summary Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-4">
            <span className="text-xs font-bold text-on-surface-variant">
              Customer
            </span>
            <p className="mt-1 font-headline text-lg font-bold text-on-surface">
              {order.customer.name}
            </p>
            <p className="text-xs text-on-surface-variant">
              {order.customer.phone || order.customer.email || "No contact"}
            </p>
          </div>

          <div className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-4">
            <span className="text-xs font-bold text-on-surface-variant">
              Delivery
            </span>
            <p className="mt-1 font-headline text-lg font-bold text-on-surface">
              {order.deliveryMethod.replace(/_/g, " ")}
            </p>
            <p className="text-xs text-on-surface-variant">
              {order.deliveryDate
                ? `Due ${formatDate(order.deliveryDate)}`
                : "Date not set"}
            </p>
          </div>

          <div className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-4">
            <span className="text-xs font-bold text-on-surface-variant">
              Order Total
            </span>
            <p className="mt-1 font-headline text-2xl font-bold tabular-nums text-on-surface">
              {formatLKR(order.totalAmount)}
            </p>
            <p className="text-xs text-on-surface-variant">
              {order.orderType} Order
            </p>
          </div>

          <div className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-4">
            <span className="text-xs font-bold text-on-surface-variant">
              FIFO Ingredient Cost
            </span>
            <p className="mt-1 font-headline text-2xl font-bold tabular-nums text-primary">
              {formatLKR(effectiveIngredientCost)}
            </p>
            <p className="text-xs text-on-surface-variant">
              {order.actualCost !== null ? "Actual deducted cost" : "Estimated cost"}
            </p>
          </div>
        </div>

        {/* Ordered Items */}
        <section className="overflow-hidden rounded-xl border border-outline-variant/40 bg-surface-container-lowest shadow-sm">
          <div className="border-b border-outline-variant/40 bg-surface-container-low px-5 py-3.5">
            <h2 className="font-headline text-lg font-bold text-on-surface">
              Ordered Items ({items.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-outline-variant/40 text-xs font-bold text-on-surface-variant">
                  <th className="px-5 py-3">Item</th>
                  <th className="px-5 py-3 text-right">Qty</th>
                  <th className="px-5 py-3 text-right">Unit Price</th>
                  <th className="px-5 py-3 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/30">
                {items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-5 py-6 text-center text-xs text-on-surface-variant"
                    >
                      No line items recorded on this order.
                    </td>
                  </tr>
                ) : (
                  items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-5 py-3 font-bold text-on-surface">
                        {item.itemName}
                      </td>
                      <td className="px-5 py-3 text-right font-bold tabular-nums">
                        {item.quantity}
                      </td>
                      <td className="px-5 py-3 text-right tabular-nums text-on-surface-variant">
                        {formatLKR(item.unitPrice)}
                      </td>
                      <td className="px-5 py-3 text-right font-bold tabular-nums text-on-surface">
                        {formatLKR(item.subtotal)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* All Ingredients Needed & FIFO Batch Deductions */}
        <section className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-lg font-bold text-on-surface">
                All Required &amp; Deducted Ingredients ({allIngredientIds.length})
              </h2>
              <p className="text-xs text-on-surface-variant">
                Shows recipe/quotation requirements along with exact FIFO
                purchase batches deducted or reserved.
              </p>
            </div>
          </div>

          {allIngredientIds.length === 0 ? (
            <p className="rounded-lg bg-surface-container-low p-6 text-center text-xs text-on-surface-variant">
              No product recipes or quotation ingredients are configured for the
              items on this order yet.
            </p>
          ) : (
            <div className="space-y-3">
              {allIngredientIds.map((ingredientId) => {
                const req = reqByIngredientId.get(ingredientId);
                const usage = usageByIngredientId.get(ingredientId);
                const name =
                  usage?.ingredientName ?? req?.ingredientName ?? "Ingredient";
                const unit = usage?.unit ?? req?.unit ?? "";
                const neededQty =
                  req?.requiredQuantity ??
                  usage?.actualQuantity ??
                  usage?.reservedQuantity ??
                  0;
                const deductedQty =
                  usage && usage.isDeducted
                    ? (usage.actualQuantity ?? usage.reservedQuantity)
                    : 0;
                const isDeducted = Boolean(usage?.isDeducted);
                const isReserved =
                  !isDeducted &&
                  Boolean(
                    usage?.batchReservations.some(
                      (b) => b.status === "RESERVED",
                    ),
                  );

                return (
                  <div
                    key={ingredientId}
                    className="rounded-xl border border-outline-variant/40 bg-surface-container-low p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-headline text-base font-bold text-on-surface">
                          {name}
                        </p>
                        <p className="text-xs text-on-surface-variant">
                          Needed:{" "}
                          <span className="font-bold text-on-surface">
                            {formatQty(neededQty)} {unit}
                          </span>
                          {usage && (
                            <>
                              {" "}
                              ·{" "}
                              {isDeducted
                                ? `Deducted: ${formatQty(deductedQty)} ${unit}`
                                : `Reserved: ${formatQty(usage.reservedQuantity)} ${unit}`}
                            </>
                          )}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        {!isDeducted && order.status !== "CANCELLED" && (
                          <label className="flex items-center gap-1.5 text-xs font-bold text-on-surface-variant">
                            <span>Actual Qty ({unit}):</span>
                            <input
                              type="number"
                              step="0.001"
                              min="0"
                              value={
                                actualQtyInputs[ingredientId] ??
                                String(neededQty)
                              }
                              onChange={(e) =>
                                setActualQtyInputs((prev) => ({
                                  ...prev,
                                  [ingredientId]: e.target.value,
                                }))
                              }
                              className="w-24 rounded-lg border border-outline-variant bg-surface px-2.5 py-1 text-right text-xs font-bold tabular-nums text-on-surface focus:border-primary focus:outline-none"
                            />
                          </label>
                        )}

                        {usage ? (
                          <span className="font-headline text-base font-bold tabular-nums text-on-surface">
                            {formatLKR(usage.lineCost)}
                          </span>
                        ) : req ? (
                          <span className="text-xs font-bold tabular-nums text-on-surface-variant">
                            Est. {formatLKR(req.requiredQuantity * req.currentUnitPrice)}
                          </span>
                        ) : null}

                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            isDeducted
                              ? "bg-secondary-container text-[#536647]"
                              : isReserved
                                ? "bg-primary/15 text-primary"
                                : "bg-error-container text-[#93000A]"
                          }`}
                        >
                          {isDeducted
                            ? "Deducted from Batches"
                            : isReserved
                              ? "Reserved"
                              : "Pending Deduction"}
                        </span>
                      </div>
                    </div>

                    {usage && usage.batchReservations.length > 0 && (
                      <div className="mt-3 space-y-1.5 border-t border-outline-variant/30 pt-2.5">
                        {usage.batchReservations.map((batch) => (
                          <div
                            key={batch.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-container-lowest px-3 py-2 text-xs"
                          >
                            <div>
                              <span className="font-admin-mono font-bold text-on-surface">
                                {formatBatchCode(
                                  batch.stockPurchaseId,
                                  batch.purchaseDate,
                                )}
                              </span>
                              <span className="ml-2 text-on-surface-variant">
                                Purchased {formatDate(batch.purchaseDate)}
                                {batch.supplierName
                                  ? ` · ${batch.supplierName}`
                                  : ""}
                              </span>
                            </div>
                            <div className="flex items-center gap-3 tabular-nums">
                              <span className="font-bold text-on-surface">
                                {formatQty(
                                  batch.quantityUsed ?? batch.quantityReserved,
                                )}{" "}
                                {unit} × {formatLKR(batch.unitCost)} ={" "}
                                {formatLKR(batch.lineCost)}
                              </span>
                              <span className="rounded-full bg-surface-container px-2 py-0.5 text-[10px] font-bold text-on-surface-variant">
                                {batch.status}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Order Stock Movements Audit Log */}
        <section className="overflow-hidden rounded-xl border border-outline-variant/40 bg-surface-container-lowest shadow-sm">
          <div className="border-b border-outline-variant/40 bg-surface-container-low px-5 py-3.5">
            <h2 className="font-headline text-lg font-bold text-on-surface">
              Inventory Audit Movements for Order ({movements.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-outline-variant/40 font-bold text-on-surface-variant">
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Ingredient</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Qty</th>
                  <th className="px-4 py-3">Batch</th>
                  <th className="px-4 py-3">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/30">
                {movements.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-6 text-center text-on-surface-variant"
                    >
                      No inventory movements logged for this order yet.
                    </td>
                  </tr>
                ) : (
                  movements.map((move) => (
                    <tr key={move.id}>
                      <td className="px-4 py-3 text-on-surface-variant">
                        {formatDateTime(move.createdAt)}
                      </td>
                      <td className="px-4 py-3 font-bold text-on-surface">
                        {move.ingredientName}
                      </td>
                      <td className="px-4 py-3 font-bold text-primary">
                        {move.type}
                      </td>
                      <td className="px-4 py-3 font-bold tabular-nums">
                        {formatQty(move.quantity)} {move.unit}
                      </td>
                      <td className="px-4 py-3 text-on-surface-variant">
                        {move.stockPurchaseId && move.purchaseDate
                          ? formatBatchCode(
                              move.stockPurchaseId,
                              move.purchaseDate,
                            )
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-on-surface-variant">
                        {move.notes || "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
