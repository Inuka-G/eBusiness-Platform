"use client";

import { useMemo, useState } from "react";
import { ApiError } from "@/lib/api/client";
import { recordStockPurchase } from "@/lib/api/inventory";
import type {
  IngredientSummary,
  RecordStockPurchaseResponse,
} from "@/types/inventory";
import {
  formatLKR,
  formatQty,
  formatTwoDecimalNumber,
  isValidTwoDecimalInput,
  roundCents,
  toDateInputValue,
} from "@/components/admin/inventory/formatters";

interface PurchaseBatchModalProps {
  open: boolean;
  ingredients: IngredientSummary[];
  initialIngredientId?: string | null;
  onClose: () => void;
  onPurchased: (response: RecordStockPurchaseResponse) => void;
}

const CUSTOM_SUPPLIER_OPTION = "__custom_supplier__";

function PurchaseBatchModalInner({
  ingredients,
  initialIngredientId,
  onClose,
  onPurchased,
}: Omit<PurchaseBatchModalProps, "open">) {
  const defaultId =
    initialIngredientId &&
    ingredients.some((item) => item.id === initialIngredientId)
      ? initialIngredientId
      : (ingredients[0]?.id ?? "");

  const defaultItem = ingredients.find((item) => item.id === defaultId) ?? null;

  const [ingredientId, setIngredientId] = useState(defaultId);
  const [quantity, setQuantity] = useState("");
  const [unitPrice, setUnitPrice] = useState(
    defaultItem && defaultItem.currentUnitPrice > 0
      ? formatTwoDecimalNumber(defaultItem.currentUnitPrice)
      : "",
  );
  const [purchaseDate, setPurchaseDate] = useState(toDateInputValue());
  const [supplierName, setSupplierName] = useState(
    defaultItem?.preferredSupplier ?? defaultItem?.alternativeSupplier ?? "",
  );
  const [isCustomSupplier, setIsCustomSupplier] = useState(false);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const selectedIngredient = useMemo(
    () => ingredients.find((item) => item.id === ingredientId) ?? null,
    [ingredients, ingredientId],
  );

  const supplierOptions = useMemo(() => {
    const alt = selectedIngredient?.alternativeSupplier?.trim();
    if (!alt) return [];

    const options: Array<{ value: string; label: string }> = [];
    const pref = selectedIngredient?.preferredSupplier?.trim();
    if (pref) {
      options.push({ value: pref, label: `${pref} (Preferred)` });
    }
    if (!pref || alt.toLowerCase() !== pref.toLowerCase()) {
      options.push({ value: alt, label: `${alt} (Alternative)` });
    }
    return options;
  }, [selectedIngredient]);

  const handleIngredientChange = (nextId: string) => {
    setIngredientId(nextId);
    const nextItem = ingredients.find((item) => item.id === nextId);
    if (nextItem) {
      setSupplierName(
        nextItem.preferredSupplier ?? nextItem.alternativeSupplier ?? "",
      );
      setIsCustomSupplier(false);
      setUnitPrice(
        nextItem.currentUnitPrice > 0
          ? formatTwoDecimalNumber(nextItem.currentUnitPrice)
          : "",
      );
    }
  };

  const parsedQty = Number(quantity);
  const parsedPrice = Number(unitPrice);
  const totalCost =
    Number.isFinite(parsedQty) &&
    parsedQty > 0 &&
    Number.isFinite(parsedPrice) &&
    parsedPrice >= 0
      ? parsedQty * parsedPrice
      : 0;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");

    if (!ingredientId) {
      setError("Please select an ingredient.");
      return;
    }
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setError("Quantity must be greater than 0.");
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError("Unit price must be 0 or greater.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await recordStockPurchase({
        ingredientId,
        quantity: parsedQty,
        unitPrice: roundCents(parsedPrice),
        purchaseDate: purchaseDate
          ? new Date(`${purchaseDate}T00:00:00.000Z`).toISOString()
          : undefined,
        supplierName: supplierName.trim() || null,
        notes: notes.trim() || null,
      });
      onPurchased(response);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to record purchase batch.",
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
      aria-labelledby="purchase-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-outline-variant/60 bg-surface-container-lowest shadow-xl">
        <div className="flex items-center justify-between border-b border-outline-variant/50 px-6 py-4">
          <div>
            <h2
              id="purchase-modal-title"
              className="font-headline text-2xl font-bold text-on-surface"
            >
              Add Purchase Batch
            </h2>
            <p className="text-xs text-on-surface-variant">
              New stock is tracked as a separate FIFO batch at its exact unit
              price.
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

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-6">
          {error && (
            <div className="rounded-lg border border-error/40 bg-error-container px-4 py-2.5 text-sm font-bold text-[#93000A]">
              {error}
            </div>
          )}

          {ingredients.length === 0 ? (
            <div className="rounded-lg border border-outline-variant bg-surface-container-low p-4 text-sm text-on-surface-variant">
              Create an ingredient first before logging a purchase batch.
            </div>
          ) : (
            <>
              <div>
                <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                  Ingredient *
                </label>
                <select
                  value={ingredientId}
                  onChange={(e) => handleIngredientChange(e.target.value)}
                  className="w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                  required
                >
                  {ingredients.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} ({formatQty(item.availableStock)} {item.unit}{" "}
                      avail.)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                    Quantity Purchased{" "}
                    {selectedIngredient ? `(${selectedIngredient.unit})` : ""} *
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    placeholder="e.g. 5"
                    className="w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm tabular-nums text-on-surface focus:border-primary focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                    Unit Price (LKR / {selectedIngredient?.unit ?? "unit"}) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={unitPrice}
                    onChange={(e) => {
                      if (isValidTwoDecimalInput(e.target.value)) {
                        setUnitPrice(e.target.value);
                      }
                    }}
                    placeholder="e.g. 1850.00"
                    className="w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm tabular-nums text-on-surface focus:border-primary focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                    Purchase Date *
                  </label>
                  <input
                    type="date"
                    value={purchaseDate}
                    onChange={(e) => setPurchaseDate(e.target.value)}
                    className="w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                    Supplier Name
                  </label>
                  {supplierOptions.length > 0 ? (
                    <>
                      <select
                        value={
                          isCustomSupplier ||
                          (supplierName.trim() !== "" &&
                            !supplierOptions.some(
                              (opt) => opt.value === supplierName,
                            ))
                            ? CUSTOM_SUPPLIER_OPTION
                            : supplierName
                        }
                        onChange={(e) => {
                          const next = e.target.value;
                          if (next === CUSTOM_SUPPLIER_OPTION) {
                            setIsCustomSupplier(true);
                            setSupplierName("");
                          } else {
                            setIsCustomSupplier(false);
                            setSupplierName(next);
                          }
                        }}
                        className="w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                      >
                        {supplierOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                        <option value={CUSTOM_SUPPLIER_OPTION}>
                          Other (custom)...
                        </option>
                      </select>
                      {(isCustomSupplier ||
                        (supplierName.trim() !== "" &&
                          !supplierOptions.some(
                            (opt) => opt.value === supplierName,
                          ))) && (
                        <input
                          type="text"
                          value={supplierName}
                          onChange={(e) => setSupplierName(e.target.value)}
                          placeholder="Enter supplier name"
                          className="mt-2 w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                        />
                      )}
                    </>
                  ) : (
                    <input
                      type="text"
                      value={supplierName}
                      onChange={(e) => setSupplierName(e.target.value)}
                      placeholder="e.g. Keells / Pettah Market"
                      className="w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                  Notes / Receipt Reference
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional invoice no., expiry note..."
                  className="w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-outline-variant/50 bg-surface-container-low px-4 py-3">
                <span className="text-xs font-bold text-on-surface-variant">
                  Batch Total Cost
                </span>
                <span className="font-headline text-2xl font-bold tabular-nums text-primary">
                  {formatLKR(totalCost)}
                </span>
              </div>
            </>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-outline-variant/40 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-outline-variant bg-surface-container-low px-4 py-2 text-sm font-bold text-on-surface-variant hover:bg-surface-container"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || ingredients.length === 0}
              className="rounded-full bg-primary px-5 py-2 text-sm font-bold text-white transition-colors hover:bg-primary-container disabled:opacity-60"
            >
              {submitting ? "Recording..." : "Save Purchase Batch"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function PurchaseBatchModal({
  open,
  ingredients,
  initialIngredientId,
  onClose,
  onPurchased,
}: PurchaseBatchModalProps) {
  if (!open) return null;
  return (
    <PurchaseBatchModalInner
      key={initialIngredientId ?? "default-purchase"}
      ingredients={ingredients}
      initialIngredientId={initialIngredientId}
      onClose={onClose}
      onPurchased={onPurchased}
    />
  );
}
