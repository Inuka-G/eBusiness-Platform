"use client";

import { useMemo, useState } from "react";
import { ApiError } from "@/lib/api/client";
import {
  adjustStockForCancelledOrder,
  deductActualUsageForOrder,
  getOrderReservations,
  recordManualStockAdjustment,
} from "@/lib/api/inventory";
import type {
  CancelOrderStockResponse,
  DeductOrderUsageResponse,
  IngredientSummary,
  InventoryOrderOption,
  ManualStockAdjustmentResponse,
  OrderReservationsResponse,
  StockBatchSummary,
} from "@/types/inventory";
import OrderSelector from "@/components/admin/inventory/OrderSelector";
import {
  formatBatchCode,
  formatDate,
  formatLKR,
  formatQty,
  formatTwoDecimalNumber,
  isValidTwoDecimalInput,
  roundCents,
} from "@/components/admin/inventory/formatters";

interface RecordUsageModalProps {
  open: boolean;
  ingredients: IngredientSummary[];
  batches?: StockBatchSummary[];
  orders?: InventoryOrderOption[];
  loadingOrders?: boolean;
  initialIngredientId?: string | null;
  onClose: () => void;
  onCompleted: (summaryMessage: string) => void;
}

type ModalTab = "manual" | "order-deduct" | "order-cancel";

function RecordUsageModalInner({
  ingredients,
  batches = [],
  orders = [],
  loadingOrders = false,
  initialIngredientId,
  onClose,
  onCompleted,
}: Omit<RecordUsageModalProps, "open">) {
  const defaultId =
    initialIngredientId &&
    ingredients.some((item) => item.id === initialIngredientId)
      ? initialIngredientId
      : (ingredients[0]?.id ?? "");

  const [activeTab, setActiveTab] = useState<ModalTab>("manual");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Tab 1: Manual adjustment / wastage
  const [manualIngredientId, setManualIngredientId] = useState(defaultId);
  const [manualType, setManualType] = useState<"WASTAGE" | "ADJUSTMENT">(
    "WASTAGE",
  );
  const [manualDirection, setManualDirection] = useState<
    "DECREASE" | "INCREASE"
  >("DECREASE");
  const [manualQty, setManualQty] = useState("");
  const [manualBatchId, setManualBatchId] = useState("");
  const [manualUnitPrice, setManualUnitPrice] = useState("");
  const [manualNotes, setManualNotes] = useState("");
  const [manualResult, setManualResult] =
    useState<ManualStockAdjustmentResponse | null>(null);

  // Tab 2: Order actual usage deduction
  const [deductOrderId, setDeductOrderId] = useState("");
  const [loadedOrderForDeduct, setLoadedOrderForDeduct] =
    useState<OrderReservationsResponse | null>(null);
  const [actualQtyInputs, setActualQtyInputs] = useState<
    Record<string, string>
  >({});
  const [extraIngredientId, setExtraIngredientId] = useState("");
  const [extraQty, setExtraQty] = useState("");
  const [deductNotes, setDeductNotes] = useState("");
  const [deductResult, setDeductResult] =
    useState<DeductOrderUsageResponse | null>(null);

  // Tab 3: Order cancellation adjustment
  const [cancelOrderId, setCancelOrderId] = useState("");
  const [loadedOrderForCancel, setLoadedOrderForCancel] =
    useState<OrderReservationsResponse | null>(null);
  const [cancelMode, setCancelMode] = useState<"RELEASE_ALL" | "PARTIAL_WASTE">(
    "RELEASE_ALL",
  );
  const [wasteQtyInputs, setWasteQtyInputs] = useState<Record<string, string>>(
    {},
  );
  const [cancelNotes, setCancelNotes] = useState("");
  const [cancelResult, setCancelResult] =
    useState<CancelOrderStockResponse | null>(null);

  const selectedManualIngredient =
    ingredients.find((item) => item.id === manualIngredientId) ?? null;

  const effectiveDirection =
    manualType === "WASTAGE" ? "DECREASE" : manualDirection;

  const relevantBatches = useMemo(() => {
    if (!manualIngredientId) return [];

    return batches
      .filter((batch) => {
        if (batch.ingredientId !== manualIngredientId) return false;
        return effectiveDirection === "DECREASE"
          ? batch.quantityAvailable > 0
          : batch.quantityRemaining > 0;
      })
      .sort((a, b) => {
        const dateDiff =
          new Date(a.purchaseDate).getTime() -
          new Date(b.purchaseDate).getTime();
        if (dateDiff !== 0) return dateDiff;
        const createdDiff =
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        if (createdDiff !== 0) return createdDiff;
        return a.id.localeCompare(b.id);
      });
  }, [batches, manualIngredientId, effectiveDirection]);

  const selectedBatchId = relevantBatches.some((b) => b.id === manualBatchId)
    ? manualBatchId
    : "";

  const handleManualSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setManualResult(null);

    const parsedQty = Number(manualQty);
    if (!manualIngredientId) {
      setError("Please select an ingredient.");
      return;
    }
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setError("Quantity must be greater than 0.");
      return;
    }
    if (!manualNotes.trim()) {
      setError("Please enter a reason/note for this adjustment.");
      return;
    }

    const effectiveDirection =
      manualType === "WASTAGE" ? "DECREASE" : manualDirection;
    const parsedPrice = manualUnitPrice.trim()
      ? Number(manualUnitPrice)
      : undefined;

    if (
      parsedPrice !== undefined &&
      (!Number.isFinite(parsedPrice) || parsedPrice < 0)
    ) {
      setError("Unit price must be 0 or greater.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await recordManualStockAdjustment({
        ingredientId: manualIngredientId,
        type: manualType,
        direction: effectiveDirection,
        quantity: parsedQty,
        stockPurchaseId: selectedBatchId || null,
        unitPrice:
          effectiveDirection === "INCREASE" && parsedPrice !== undefined
            ? roundCents(parsedPrice)
            : undefined,
        notes: manualNotes.trim(),
      });
      setManualResult(result);
      onCompleted(
        `${result.type === "WASTAGE" ? "Wastage" : "Stock adjustment"} recorded for ${result.ingredient.name}.`,
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to record stock adjustment.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoadOrderForDeduct = async (overrideOrderId?: string) => {
    setError("");
    setDeductResult(null);
    const trimmed = (overrideOrderId ?? deductOrderId).trim();
    if (!trimmed) {
      setError("Select an order or enter an Order ID first.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await getOrderReservations(trimmed);
      setLoadedOrderForDeduct(res);
      const initialActuals: Record<string, string> = {};
      for (const usage of res.usages) {
        if (!usage.isDeducted) {
          initialActuals[usage.ingredientId] = String(usage.reservedQuantity);
        }
      }
      setActualQtyInputs(initialActuals);
    } catch (err) {
      setLoadedOrderForDeduct(null);
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to load order reservations.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeductSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setDeductResult(null);

    const trimmedOrderId = deductOrderId.trim();
    if (!trimmedOrderId) {
      setError("Order ID is required.");
      return;
    }

    const items: Array<{ ingredientId: string; actualQuantity: number }> = [];

    if (loadedOrderForDeduct) {
      for (const usage of loadedOrderForDeduct.usages) {
        if (usage.isDeducted) continue;
        const val = Number(
          actualQtyInputs[usage.ingredientId] ?? usage.reservedQuantity,
        );
        if (!Number.isFinite(val) || val < 0) {
          setError(
            `Actual quantity for ${usage.ingredientName} must be 0 or greater.`,
          );
          return;
        }
        items.push({ ingredientId: usage.ingredientId, actualQuantity: val });
      }
    }

    if (extraIngredientId && extraQty.trim()) {
      const parsedExtra = Number(extraQty);
      if (!Number.isFinite(parsedExtra) || parsedExtra < 0) {
        setError("Extra ingredient quantity must be 0 or greater.");
        return;
      }
      if (!items.some((i) => i.ingredientId === extraIngredientId)) {
        items.push({
          ingredientId: extraIngredientId,
          actualQuantity: parsedExtra,
        });
      }
    }

    setSubmitting(true);
    try {
      const res = await deductActualUsageForOrder(trimmedOrderId, {
        ...(items.length > 0 ? { items } : {}),
        notes: deductNotes.trim() || null,
      });
      setDeductResult(res);
      onCompleted(
        `Actual usage deducted for Order #${res.orderNumber} (${formatLKR(res.totalActualIngredientCost)}).`,
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to deduct order usage.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoadOrderForCancel = async (overrideOrderId?: string) => {
    setError("");
    setCancelResult(null);
    const trimmed = (overrideOrderId ?? cancelOrderId).trim();
    if (!trimmed) {
      setError("Select an order or enter an Order ID first.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await getOrderReservations(trimmed);
      setLoadedOrderForCancel(res);
      const initialWaste: Record<string, string> = {};
      for (const usage of res.usages) {
        if (!usage.isDeducted) {
          initialWaste[usage.ingredientId] = "0";
        }
      }
      setWasteQtyInputs(initialWaste);
    } catch (err) {
      setLoadedOrderForCancel(null);
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to load order reservations.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setCancelResult(null);

    const trimmedOrderId = cancelOrderId.trim();
    if (!trimmedOrderId) {
      setError("Order ID is required.");
      return;
    }

    const wastedItems: Array<{ ingredientId: string; wastedQuantity: number }> =
      [];

    if (cancelMode === "PARTIAL_WASTE") {
      if (!loadedOrderForCancel) {
        setError(
          "Click 'Load Reservations' first to enter wasted quantities per ingredient.",
        );
        return;
      }

      for (const usage of loadedOrderForCancel.usages) {
        if (usage.isDeducted) continue;
        const val = Number(wasteQtyInputs[usage.ingredientId] ?? "0");
        if (!Number.isFinite(val) || val < 0) {
          setError(
            `Wasted quantity for ${usage.ingredientName} must be 0 or greater.`,
          );
          return;
        }
        wastedItems.push({
          ingredientId: usage.ingredientId,
          wastedQuantity: val,
        });
      }

      if (wastedItems.length === 0) {
        setError("No active reserved items found on this order.");
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await adjustStockForCancelledOrder(trimmedOrderId, {
        mode: cancelMode,
        ...(cancelMode === "PARTIAL_WASTE" ? { wastedItems } : {}),
        notes: cancelNotes.trim() || null,
      });
      setCancelResult(res);
      onCompleted(
        `Cancellation stock adjusted for Order #${res.orderNumber}.`,
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to adjust stock for cancelled order.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="usage-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-outline-variant/60 bg-surface-container-lowest shadow-xl">
        <div className="flex items-center justify-between border-b border-outline-variant/50 px-6 py-4">
          <div>
            <h2
              id="usage-modal-title"
              className="font-headline text-2xl font-bold text-on-surface"
            >
              Record Usage &amp; Stock Adjustments
            </h2>
            <p className="text-xs text-on-surface-variant">
              Deduct preparation usage, adjust wastage, or release cancelled
              order reservations (FIFO).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-outline-variant/40 bg-surface-container-low px-6 py-3">
          <button
            type="button"
            onClick={() => {
              setActiveTab("manual");
              setError("");
            }}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
              activeTab === "manual"
                ? "bg-primary text-white"
                : "bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container"
            }`}
          >
            Manual Wastage / Stocktake
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("order-deduct");
              setError("");
            }}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
              activeTab === "order-deduct"
                ? "bg-primary text-white"
                : "bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container"
            }`}
          >
            Order Actual Usage (After Prep)
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("order-cancel");
              setError("");
            }}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
              activeTab === "order-cancel"
                ? "bg-primary text-white"
                : "bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container"
            }`}
          >
            Cancel Order Release
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {error && (
            <div className="rounded-lg border border-error/40 bg-error-container px-4 py-2.5 text-sm font-bold text-[#93000A]">
              {error}
            </div>
          )}

          {activeTab === "manual" && (
            <form
              onSubmit={(e) => void handleManualSubmit(e)}
              className="space-y-4"
            >
              <div>
                <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                  Ingredient *
                </label>
                <select
                  value={manualIngredientId}
                  onChange={(e) => {
                    setManualIngredientId(e.target.value);
                    setManualBatchId("");
                  }}
                  className="w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                  required
                >
                  {ingredients.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} ({formatQty(item.availableStock)} {item.unit}{" "}
                      available)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                    Movement Type
                  </label>
                  <select
                    value={manualType}
                    onChange={(e) =>
                      setManualType(
                        e.target.value as "WASTAGE" | "ADJUSTMENT",
                      )
                    }
                    className="w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                  >
                    <option value="WASTAGE">Wastage / Spoilage</option>
                    <option value="ADJUSTMENT">Stocktake Adjustment</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                    Direction (Add / Remove)
                  </label>
                  {manualType === "WASTAGE" ? (
                    <div className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3.5 py-2 text-sm text-on-surface-variant">
                      Remove stock (-)
                    </div>
                  ) : (
                    <select
                      value={effectiveDirection}
                      onChange={(e) => {
                        setManualDirection(
                          e.target.value as "DECREASE" | "INCREASE",
                        );
                        setManualBatchId("");
                      }}
                      className="w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                    >
                      <option value="DECREASE">Remove stock (-)</option>
                      <option value="INCREASE">Add stock (+)</option>
                    </select>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                    Quantity{" "}
                    {selectedManualIngredient
                      ? `(${selectedManualIngredient.unit})`
                      : ""}{" "}
                    *
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    value={manualQty}
                    onChange={(e) => setManualQty(e.target.value)}
                    placeholder="e.g. 0.5"
                    className="w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm tabular-nums text-on-surface focus:border-primary focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                    Target Batch (Optional · {relevantBatches.length} available)
                  </label>
                  <select
                    value={selectedBatchId}
                    onChange={(e) => setManualBatchId(e.target.value)}
                    className="w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                  >
                    <option value="">
                      {effectiveDirection === "DECREASE"
                        ? "Auto (FIFO — oldest available batch first)"
                        : "Auto (Create new stocktake batch)"}
                    </option>
                    {relevantBatches.map((b, idx) => (
                      <option key={b.id} value={b.id}>
                        #{idx + 1} FIFO · {formatBatchCode(b.id, b.purchaseDate)}{" "}
                        ({formatDate(b.purchaseDate)}) ·{" "}
                        {formatQty(b.quantityAvailable)} {b.unit ?? ""} avail. ·{" "}
                        {formatLKR(b.unitPrice)}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-[11px] text-on-surface-variant">
                    {manualType === "WASTAGE"
                      ? "Wastage always removes spoiled/damaged stock."
                      : effectiveDirection === "DECREASE"
                        ? "Removes missing stock found during a count."
                        : "Adds extra unrecorded stock found in the kitchen."}
                  </p>
                </div>

                {manualType === "ADJUSTMENT" &&
                  manualDirection === "INCREASE" &&
                  !selectedBatchId && (
                    <div>
                      <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                        Unit Price for New Batch (LKR)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={manualUnitPrice}
                        onChange={(e) => {
                          if (isValidTwoDecimalInput(e.target.value)) {
                            setManualUnitPrice(e.target.value);
                          }
                        }}
                        placeholder={
                          selectedManualIngredient
                            ? formatTwoDecimalNumber(
                                selectedManualIngredient.currentUnitPrice,
                              )
                            : "0"
                        }
                        className="w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm tabular-nums text-on-surface focus:border-primary focus:outline-none"
                      />
                    </div>
                  )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                  Reason / Notes *
                </label>
                <input
                  type="text"
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  placeholder="e.g. Expired butter discarded / kitchen stocktake recount"
                  className="w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                  required
                />
              </div>

              {manualResult && (
                <div className="rounded-xl border border-secondary/40 bg-secondary-container/40 p-3 text-xs text-[#536647]">
                  <p className="font-bold">
                    Updated {manualResult.ingredient.name}: On hand{" "}
                    {formatQty(manualResult.ingredient.currentStock)}{" "}
                    {manualResult.ingredient.unit} · Available{" "}
                    {formatQty(manualResult.ingredient.availableStock)}{" "}
                    {manualResult.ingredient.unit}
                  </p>
                </div>
              )}

              <div className="flex justify-end gap-3 border-t border-outline-variant/40 pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full border border-outline-variant bg-surface-container-low px-4 py-2 text-sm font-bold text-on-surface-variant"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={submitting || ingredients.length === 0}
                  className="rounded-full bg-primary px-5 py-2 text-sm font-bold text-white hover:bg-primary-container disabled:opacity-60"
                >
                  {submitting ? "Saving..." : "Apply Adjustment"}
                </button>
              </div>
            </form>
          )}

          {activeTab === "order-deduct" && (
            <form
              onSubmit={(e) => void handleDeductSubmit(e)}
              className="space-y-4"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                    Order *
                  </label>
                  <OrderSelector
                    orders={orders}
                    loading={loadingOrders}
                    value={deductOrderId}
                    onChange={setDeductOrderId}
                    onSelectOrder={(order) =>
                      void handleLoadOrderForDeduct(order.id)
                    }
                    preferredStatuses={[
                      "IN_PREPARATION",
                      "CONFIRMED",
                      "READY_FOR_DELIVERY",
                    ]}
                    placeholder="Search order by # or customer, or paste ID..."
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleLoadOrderForDeduct()}
                  disabled={submitting}
                  className="rounded-full border border-outline-variant bg-surface-container-low px-4 py-2 text-xs font-bold text-primary hover:bg-surface-container"
                >
                  Load Reservations
                </button>
              </div>

              {loadedOrderForDeduct && (
                <div className="space-y-2 rounded-xl border border-outline-variant/40 bg-surface-container-low p-4">
                  <p className="text-xs font-bold text-on-surface">
                    Order #{loadedOrderForDeduct.orderNumber} (
                    {loadedOrderForDeduct.orderStatus})
                  </p>
                  {loadedOrderForDeduct.usages.filter((u) => !u.isDeducted)
                    .length === 0 ? (
                    <p className="text-xs text-on-surface-variant">
                      No pending reserved ingredients on this order. You can
                      still deduct an unreserved ingredient below.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {loadedOrderForDeduct.usages
                        .filter((u) => !u.isDeducted)
                        .map((usage) => (
                          <div
                            key={usage.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-container-lowest p-2.5 text-xs"
                          >
                            <div>
                              <p className="font-bold text-on-surface">
                                {usage.ingredientName}
                              </p>
                              <p className="text-on-surface-variant">
                                Reserved: {formatQty(usage.reservedQuantity)}{" "}
                                {usage.unit}
                              </p>
                            </div>
                            <label className="flex items-center gap-2 font-bold text-on-surface-variant">
                              Actual ({usage.unit}):
                              <input
                                type="number"
                                step="0.001"
                                min="0"
                                value={
                                  actualQtyInputs[usage.ingredientId] ??
                                  String(usage.reservedQuantity)
                                }
                                onChange={(e) =>
                                  setActualQtyInputs((prev) => ({
                                    ...prev,
                                    [usage.ingredientId]: e.target.value,
                                  }))
                                }
                                className="w-28 rounded-lg border border-outline-variant bg-surface px-2.5 py-1 text-right tabular-nums text-on-surface"
                              />
                            </label>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 rounded-xl border border-outline-variant/40 bg-surface-container-low p-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                    Extra Unreserved Ingredient (Optional)
                  </label>
                  <select
                    value={extraIngredientId}
                    onChange={(e) => setExtraIngredientId(e.target.value)}
                    className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-1.5 text-xs text-on-surface"
                  >
                    <option value="">None</option>
                    {ingredients.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} ({item.unit})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                    Extra Actual Qty Used
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    value={extraQty}
                    onChange={(e) => setExtraQty(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-1.5 text-xs tabular-nums text-on-surface"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                  Preparation Notes (Optional)
                </label>
                <input
                  type="text"
                  value={deductNotes}
                  onChange={(e) => setDeductNotes(e.target.value)}
                  placeholder="Optional note on variance..."
                  className="w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm text-on-surface"
                />
              </div>

              {deductResult && (
                <div className="space-y-1 rounded-xl border border-secondary/40 bg-secondary-container/40 p-3 text-xs text-[#536647]">
                  <p className="font-bold">
                    Deducted Order #{deductResult.orderNumber} — Actual FIFO
                    Cost: {formatLKR(deductResult.totalActualIngredientCost)}
                  </p>
                  {deductResult.deductedItems.map((item) => (
                    <p key={item.ingredientId}>
                      • {item.ingredientName}: {formatQty(item.actualQuantity)}{" "}
                      {item.unit} (variance {item.variance >= 0 ? "+" : ""}
                      {formatQty(item.variance)} {item.unit}) —{" "}
                      {formatLKR(item.actualCost)}
                    </p>
                  ))}
                  {deductResult.lowStockAlertsTriggered.length > 0 && (
                    <p className="font-bold text-[#93000A]">
                      Low-stock alert triggered for:{" "}
                      {deductResult.lowStockAlertsTriggered
                        .map((i) => i.name)
                        .join(", ")}
                    </p>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-3 border-t border-outline-variant/40 pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full border border-outline-variant bg-surface-container-low px-4 py-2 text-sm font-bold text-on-surface-variant"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-full bg-primary px-5 py-2 text-sm font-bold text-white hover:bg-primary-container disabled:opacity-60"
                >
                  {submitting ? "Deducting..." : "Confirm Actual Deduction"}
                </button>
              </div>
            </form>
          )}

          {activeTab === "order-cancel" && (
            <form
              onSubmit={(e) => void handleCancelSubmit(e)}
              className="space-y-4"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                    Cancelled Order *
                  </label>
                  <OrderSelector
                    orders={orders}
                    loading={loadingOrders}
                    value={cancelOrderId}
                    onChange={setCancelOrderId}
                    onSelectOrder={(order) =>
                      void handleLoadOrderForCancel(order.id)
                    }
                    preferredStatuses={[
                      "CANCELLED",
                      "CONFIRMED",
                      "IN_PREPARATION",
                    ]}
                    placeholder="Search order by # or customer, or paste ID..."
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleLoadOrderForCancel()}
                  disabled={submitting}
                  className="rounded-full border border-outline-variant bg-surface-container-low px-4 py-2 text-xs font-bold text-primary hover:bg-surface-container"
                >
                  Load Reservations
                </button>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                  Cancellation Adjustment Mode
                </label>
                <select
                  value={cancelMode}
                  onChange={(e) =>
                    setCancelMode(
                      e.target.value as "RELEASE_ALL" | "PARTIAL_WASTE",
                    )
                  }
                  className="w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm text-on-surface"
                >
                  <option value="RELEASE_ALL">
                    Release All Reservations Back to Available Stock
                  </option>
                  <option value="PARTIAL_WASTE">
                    Partial Prep Wastage + Return Unused Stock
                  </option>
                </select>
              </div>

              {loadedOrderForCancel && (
                <div className="space-y-2 rounded-xl border border-outline-variant/40 bg-surface-container-low p-4">
                  <p className="text-xs font-bold text-on-surface">
                    Order #{loadedOrderForCancel.orderNumber} Active
                    Reservations
                  </p>
                  {loadedOrderForCancel.usages.filter((u) => !u.isDeducted)
                    .length === 0 ? (
                    <p className="text-xs text-on-surface-variant">
                      No active un-deducted reservations found on this order.
                    </p>
                  ) : (
                    loadedOrderForCancel.usages
                      .filter((u) => !u.isDeducted)
                      .map((usage) => (
                        <div
                          key={usage.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-container-lowest p-2.5 text-xs"
                        >
                          <div>
                            <p className="font-bold text-on-surface">
                              {usage.ingredientName}
                            </p>
                            <p className="text-on-surface-variant">
                              Reserved: {formatQty(usage.reservedQuantity)}{" "}
                              {usage.unit}
                            </p>
                          </div>
                          {cancelMode === "PARTIAL_WASTE" && (
                            <label className="flex items-center gap-2 font-bold text-on-surface-variant">
                              Wasted ({usage.unit}):
                              <input
                                type="number"
                                step="0.001"
                                min="0"
                                max={usage.reservedQuantity}
                                value={
                                  wasteQtyInputs[usage.ingredientId] ?? "0"
                                }
                                onChange={(e) =>
                                  setWasteQtyInputs((prev) => ({
                                    ...prev,
                                    [usage.ingredientId]: e.target.value,
                                  }))
                                }
                                className="w-28 rounded-lg border border-outline-variant bg-surface px-2.5 py-1 text-right tabular-nums text-on-surface"
                              />
                            </label>
                          )}
                        </div>
                      ))
                  )}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                  Cancellation Notes (Optional)
                </label>
                <input
                  type="text"
                  value={cancelNotes}
                  onChange={(e) => setCancelNotes(e.target.value)}
                  placeholder="Reason for cancellation or wastage note..."
                  className="w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm text-on-surface"
                />
              </div>

              {cancelResult && (
                <div className="space-y-1 rounded-xl border border-secondary/40 bg-secondary-container/40 p-3 text-xs text-[#536647]">
                  <p className="font-bold">
                    {cancelResult.alreadyReleased
                      ? `Order #${cancelResult.orderNumber} had no active reservations to release.`
                      : `Released reservations for Order #${cancelResult.orderNumber} (Wasted cost: ${formatLKR(cancelResult.totalWastedCost)})`}
                  </p>
                </div>
              )}

              <div className="flex justify-end gap-3 border-t border-outline-variant/40 pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full border border-outline-variant bg-surface-container-low px-4 py-2 text-sm font-bold text-on-surface-variant"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-full bg-primary px-5 py-2 text-sm font-bold text-white hover:bg-primary-container disabled:opacity-60"
                >
                  {submitting ? "Processing..." : "Confirm Cancellation Release"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default function RecordUsageModal({
  open,
  ingredients,
  batches = [],
  orders = [],
  loadingOrders = false,
  initialIngredientId,
  onClose,
  onCompleted,
}: RecordUsageModalProps) {
  if (!open) return null;
  return (
    <RecordUsageModalInner
      key={initialIngredientId ?? "default-usage"}
      ingredients={ingredients}
      batches={batches}
      orders={orders}
      loadingOrders={loadingOrders}
      initialIngredientId={initialIngredientId}
      onClose={onClose}
      onCompleted={onCompleted}
    />
  );
}
