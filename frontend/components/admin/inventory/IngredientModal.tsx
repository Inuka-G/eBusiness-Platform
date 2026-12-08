"use client";

import { useState } from "react";
import {
  formatTwoDecimalNumber,
  isValidTwoDecimalInput,
  roundCents,
} from "@/components/admin/inventory/formatters";
import { ApiError } from "@/lib/api/client";
import { createIngredient, updateIngredient } from "@/lib/api/inventory";
import type { IngredientSummary } from "@/types/inventory";

interface IngredientModalProps {
  open: boolean;
  editingIngredient: IngredientSummary | null;
  onClose: () => void;
  onSaved: (ingredient: IngredientSummary, mode: "created" | "updated") => void;
}

const COMMON_UNITS = [
  { value: "g", label: "g (grams)" },
  { value: "kg", label: "kg (kilograms)" },
  { value: "ml", label: "ml (millilitres)" },
  { value: "L", label: "L (litres)" },
  { value: "Units", label: "Units (e.g. eggs)" },
  { value: "pcs", label: "pcs (pieces)" },
  { value: "tin", label: "tin" },
  { value: "pack", label: "pack" },
  { value: "bottle", label: "bottle" },
] as const;

const CUSTOM_UNIT_OPTION = "__custom__";

function IngredientModalInner({
  editingIngredient,
  onClose,
  onSaved,
}: Omit<IngredientModalProps, "open">) {
  const initialUnit = editingIngredient?.unit ?? "g";
  const isInitialPreset = COMMON_UNITS.some((u) => u.value === initialUnit);

  const [name, setName] = useState(editingIngredient?.name ?? "");
  const [unit, setUnit] = useState(initialUnit);
  const [isCustomUnit, setIsCustomUnit] = useState(!isInitialPreset);
  const [reorderLevel, setReorderLevel] = useState(
    editingIngredient ? String(editingIngredient.reorderLevel) : "0",
  );
  const [currentUnitPrice, setCurrentUnitPrice] = useState(
    editingIngredient
      ? formatTwoDecimalNumber(editingIngredient.currentUnitPrice)
      : "0",
  );
  const [preferredSupplier, setPreferredSupplier] = useState(
    editingIngredient?.preferredSupplier ?? "",
  );
  const [alternativeSupplier, setAlternativeSupplier] = useState(
    editingIngredient?.alternativeSupplier ?? "",
  );
  const [notes, setNotes] = useState(editingIngredient?.notes ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");

    const trimmedName = name.trim();
    const trimmedUnit = unit.trim();
    const parsedReorder = Number(reorderLevel);
    const parsedPrice = Number(currentUnitPrice);

    if (!trimmedName) {
      setError("Ingredient name is required.");
      return;
    }
    if (!trimmedUnit) {
      setError("Unit is required (e.g. g, kg, ml, pcs).");
      return;
    }
    if (!Number.isFinite(parsedReorder) || parsedReorder < 0) {
      setError("Reorder level must be 0 or greater.");
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError("Unit price must be 0 or greater.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: trimmedName,
        unit: trimmedUnit,
        reorderLevel: parsedReorder,
        currentUnitPrice: roundCents(parsedPrice),
        preferredSupplier: preferredSupplier.trim() || null,
        alternativeSupplier: alternativeSupplier.trim() || null,
        notes: notes.trim() || null,
      };

      if (editingIngredient) {
        const updated = await updateIngredient(editingIngredient.id, payload);
        onSaved(updated, "updated");
      } else {
        const created = await createIngredient(payload);
        onSaved(created, "created");
      }
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to save ingredient. Please try again.",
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
      aria-labelledby="ingredient-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-outline-variant/60 bg-surface-container-lowest shadow-xl">
        <div className="flex items-center justify-between border-b border-outline-variant/50 px-6 py-4">
          <h2
            id="ingredient-modal-title"
            className="font-headline text-2xl font-bold text-on-surface"
          >
            {editingIngredient ? "Edit Ingredient" : "Add New Ingredient"}
          </h2>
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

          <div>
            <label className="mb-1 block text-xs font-bold text-on-surface-variant">
              Ingredient Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Unsalted Butter (Anchor)"
              className="w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                Unit *
              </label>
              <select
                value={isCustomUnit ? CUSTOM_UNIT_OPTION : unit}
                onChange={(e) => {
                  const next = e.target.value;
                  if (next === CUSTOM_UNIT_OPTION) {
                    setIsCustomUnit(true);
                    setUnit("");
                  } else {
                    setIsCustomUnit(false);
                    setUnit(next);
                  }
                }}
                className="w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                required={!isCustomUnit}
              >
                {COMMON_UNITS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
                <option value={CUSTOM_UNIT_OPTION}>Other (custom)...</option>
              </select>
              {isCustomUnit && (
                <input
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="Enter custom unit"
                  className="mt-2 w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                  required
                />
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                Reorder Level
              </label>
              <input
                type="number"
                step="0.001"
                min="0"
                value={reorderLevel}
                onChange={(e) => setReorderLevel(e.target.value)}
                className="w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm tabular-nums text-on-surface focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                Unit Price (LKR)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={currentUnitPrice}
                onChange={(e) => {
                  if (isValidTwoDecimalInput(e.target.value)) {
                    setCurrentUnitPrice(e.target.value);
                  }
                }}
                className="w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm tabular-nums text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                Preferred Supplier
              </label>
              <input
                type="text"
                value={preferredSupplier}
                onChange={(e) => setPreferredSupplier(e.target.value)}
                placeholder="e.g. Keells Wholesale"
                className="w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                Alternative Supplier
              </label>
              <input
                type="text"
                value={alternativeSupplier}
                onChange={(e) => setAlternativeSupplier(e.target.value)}
                placeholder="Backup supplier"
                className="w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-on-surface-variant">
              Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Storage notes, brand preference, pack size..."
              className="w-full rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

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
              disabled={submitting}
              className="rounded-full bg-primary px-5 py-2 text-sm font-bold text-white transition-colors hover:bg-primary-container disabled:opacity-60"
            >
              {submitting
                ? "Saving..."
                : editingIngredient
                  ? "Save Changes"
                  : "Create Ingredient"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function IngredientModal({
  open,
  editingIngredient,
  onClose,
  onSaved,
}: IngredientModalProps) {
  if (!open) return null;
  return (
    <IngredientModalInner
      key={editingIngredient?.id ?? "new-ingredient"}
      editingIngredient={editingIngredient}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}
