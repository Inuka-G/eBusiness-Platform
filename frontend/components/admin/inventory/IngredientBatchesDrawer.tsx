"use client";

import { useEffect, useState } from "react";
import { ApiError } from "@/lib/api/client";
import { getIngredientById } from "@/lib/api/inventory";
import type { IngredientDetails, IngredientSummary } from "@/types/inventory";
import {
  formatBatchCode,
  formatDate,
  formatDateTime,
  formatLKR,
  formatQty,
} from "@/components/admin/inventory/formatters";

interface IngredientBatchesDrawerProps {
  ingredientId: string | null;
  onClose: () => void;
  onLogPurchase: (ingredientId: string) => void;
  onRecordUsage: (ingredientId: string) => void;
  onEditIngredient: (ingredient: IngredientSummary) => void;
}

function DrawerContent({
  ingredientId,
  includeDepleted,
  onToggleDepleted,
  onClose,
  onLogPurchase,
  onRecordUsage,
  onEditIngredient,
}: {
  ingredientId: string;
  includeDepleted: boolean;
  onToggleDepleted: (checked: boolean) => void;
  onClose: () => void;
  onLogPurchase: (ingredientId: string) => void;
  onRecordUsage: (ingredientId: string) => void;
  onEditIngredient: (ingredient: IngredientSummary) => void;
}) {
  const [details, setDetails] = useState<IngredientDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const data = await getIngredientById(ingredientId, includeDepleted);
        if (!active) return;
        setDetails(data);
        setError("");
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof ApiError
            ? err.message
            : "Failed to load ingredient batches.",
        );
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [ingredientId, includeDepleted]);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40"
      role="dialog"
      aria-modal="true"
      aria-label="Ingredient FIFO batches and movements"
    >
      <div className="flex h-full w-full max-w-2xl flex-col bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-outline-variant/50 bg-surface-container-low px-6 py-4">
          <div className="min-w-0">
            <h2 className="truncate font-headline text-2xl font-bold text-on-surface">
              {details ? details.name : "Ingredient FIFO Batches"}
            </h2>
            <p className="text-xs text-on-surface-variant">
              Oldest batches are consumed first (FIFO) on confirmed order
              reservations &amp; deductions.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          {loading && (
            <div className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-6 text-center text-sm text-on-surface-variant">
              Loading FIFO batches and movement history...
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-error/40 bg-error-container px-4 py-3 text-sm font-bold text-[#93000A]">
              {error}
            </div>
          )}

          {!loading && !error && details && (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-3">
                  <span className="text-xs font-bold text-on-surface-variant">
                    On Hand
                  </span>
                  <p className="font-headline text-xl font-bold tabular-nums text-on-surface">
                    {formatQty(details.currentStock)} {details.unit}
                  </p>
                </div>
                <div className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-3">
                  <span className="text-xs font-bold text-on-surface-variant">
                    Reserved
                  </span>
                  <p className="font-headline text-xl font-bold tabular-nums text-primary">
                    {formatQty(details.reservedStock)} {details.unit}
                  </p>
                </div>
                <div className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-3">
                  <span className="text-xs font-bold text-on-surface-variant">
                    Available
                  </span>
                  <p
                    className={`font-headline text-xl font-bold tabular-nums ${
                      details.availableStock <= details.reorderLevel
                        ? "text-error"
                        : "text-[#536647]"
                    }`}
                  >
                    {formatQty(details.availableStock)} {details.unit}
                  </p>
                </div>
                <div className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-3">
                  <span className="text-xs font-bold text-on-surface-variant">
                    Reorder Level
                  </span>
                  <p className="font-headline text-xl font-bold tabular-nums text-on-surface">
                    {formatQty(details.reorderLevel)} {details.unit}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant/40 bg-surface-container-low px-4 py-3 text-xs">
                <div className="space-y-0.5 text-on-surface-variant">
                  <p>
                    Latest Unit Price:{" "}
                    <span className="font-bold text-on-surface">
                      {formatLKR(details.currentUnitPrice)} / {details.unit}
                    </span>
                  </p>
                  <p>
                    Preferred Supplier:{" "}
                    <span className="font-bold text-on-surface">
                      {details.preferredSupplier || "—"}
                    </span>
                    {details.alternativeSupplier
                      ? ` · Alt: ${details.alternativeSupplier}`
                      : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onEditIngredient(details)}
                    className="rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-1.5 font-bold text-on-surface-variant hover:bg-surface-container"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onRecordUsage(details.id)}
                    className="rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-1.5 font-bold text-primary hover:bg-surface-container"
                  >
                    Record Usage
                  </button>
                  <button
                    type="button"
                    onClick={() => onLogPurchase(details.id)}
                    className="rounded-full bg-primary px-3.5 py-1.5 font-bold text-white hover:bg-primary-container"
                  >
                    + Log Purchase
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-title text-base font-bold text-on-surface">
                    FIFO Purchase Batches ({details.batches.length})
                  </h3>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-on-surface-variant">
                    <input
                      type="checkbox"
                      checked={includeDepleted}
                      onChange={(e) => onToggleDepleted(e.target.checked)}
                      className="rounded border-outline-variant text-primary focus:ring-primary"
                    />
                    Show depleted batches
                  </label>
                </div>

                {details.batches.length === 0 ? (
                  <div className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-4 text-sm text-on-surface-variant">
                    No batches found. Log a purchase batch to add stock.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {details.batches.map((batch, index) => (
                      <div
                        key={batch.id}
                        className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {batch.status !== "DEPLETED" && (
                              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary">
                                #{index + 1} FIFO
                              </span>
                            )}
                            <span className="font-admin-mono text-sm text-on-surface">
                              {formatBatchCode(batch.id, batch.purchaseDate)}
                            </span>
                            <span className="text-xs text-on-surface-variant">
                              · {formatDate(batch.purchaseDate)}
                            </span>
                          </div>

                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                              batch.status === "ACTIVE"
                                ? "bg-secondary-container text-[#536647]"
                                : batch.status === "FULLY_RESERVED"
                                  ? "bg-surface-variant text-on-surface-variant"
                                  : "bg-surface-container-high text-on-surface-variant"
                            }`}
                          >
                            {batch.status === "ACTIVE"
                              ? "Active"
                              : batch.status === "FULLY_RESERVED"
                                ? "Fully Reserved"
                                : "Depleted"}
                          </span>
                        </div>

                        <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-on-surface-variant sm:grid-cols-4">
                          <div>
                            Unit Price:{" "}
                            <span className="font-bold tabular-nums text-on-surface">
                              {formatLKR(batch.unitPrice)}
                            </span>
                          </div>
                          <div>
                            Remaining:{" "}
                            <span className="font-bold tabular-nums text-on-surface">
                              {formatQty(batch.quantityRemaining)} /{" "}
                              {formatQty(batch.quantity)} {details.unit}
                            </span>
                          </div>
                          <div>
                            Reserved:{" "}
                            <span className="font-bold tabular-nums text-primary">
                              {formatQty(batch.quantityReserved)} {details.unit}
                            </span>
                          </div>
                          <div>
                            Available:{" "}
                            <span className="font-bold tabular-nums text-[#536647]">
                              {formatQty(batch.quantityAvailable)} {details.unit}
                            </span>
                          </div>
                        </div>

                        {(batch.supplierName || batch.notes) && (
                          <p className="mt-1.5 text-xs text-on-surface-variant">
                            {batch.supplierName
                              ? `Supplier: ${batch.supplierName}`
                              : ""}
                            {batch.supplierName && batch.notes ? " · " : ""}
                            {batch.notes ?? ""}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 className="mb-3 font-title text-base font-bold text-on-surface">
                  Recent Stock Movements ({details.recentMovements.length})
                </h3>
                {details.recentMovements.length === 0 ? (
                  <p className="text-sm text-on-surface-variant">
                    No stock movements recorded yet.
                  </p>
                ) : (
                  <div className="divide-y divide-outline-variant/30 rounded-xl border border-outline-variant/40 bg-surface-container-lowest">
                    {details.recentMovements.map((move) => (
                      <div
                        key={move.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="mr-2 rounded bg-surface-container px-2 py-0.5 font-bold text-on-surface">
                            {move.type}
                          </span>
                          <span className="font-bold tabular-nums text-on-surface">
                            {formatQty(move.quantity)} {details.unit}
                          </span>
                          {move.order && (
                            <span className="ml-2 text-primary">
                              Order #{move.order.orderNumber}
                            </span>
                          )}
                          {move.notes && (
                            <p className="mt-0.5 truncate text-on-surface-variant">
                              {move.notes}
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 text-on-surface-variant">
                          {formatDateTime(move.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function IngredientBatchesDrawer({
  ingredientId,
  onClose,
  onLogPurchase,
  onRecordUsage,
  onEditIngredient,
}: IngredientBatchesDrawerProps) {
  const [includeDepleted, setIncludeDepleted] = useState(false);

  if (!ingredientId) return null;

  return (
    <DrawerContent
      key={`${ingredientId}-${includeDepleted ? "all" : "active"}`}
      ingredientId={ingredientId}
      includeDepleted={includeDepleted}
      onToggleDepleted={setIncludeDepleted}
      onClose={onClose}
      onLogPurchase={onLogPurchase}
      onRecordUsage={onRecordUsage}
      onEditIngredient={onEditIngredient}
    />
  );
}
