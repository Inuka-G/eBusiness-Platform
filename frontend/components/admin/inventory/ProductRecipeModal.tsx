"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  formatLKR,
  formatQty,
  roundCents,
} from "@/components/admin/inventory/formatters";
import { ApiError } from "@/lib/api/client";
import { getProductRecipe, saveProductRecipe } from "@/lib/api/inventory";
import { getAdminProducts } from "@/lib/api/products";
import type {
  IngredientSummary,
  ProductRecipeResponse,
} from "@/types/inventory";
import type { AdminProduct } from "@/types/product";

interface ProductRecipeModalProps {
  open: boolean;
  ingredients: IngredientSummary[];
  initialProductId?: string | null;
  onClose: () => void;
  onSaved: (recipe: ProductRecipeResponse) => void;
}

interface RecipeDraftRow {
  key: number;
  ingredientId: string;
  quantity: string;
  notes: string;
}

function ProductRecipeModalInner({
  ingredients,
  initialProductId,
  onClose,
  onSaved,
}: Omit<ProductRecipeModalProps, "open">) {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [selectedProductId, setSelectedProductId] = useState(
    initialProductId ?? "",
  );
  const [productSearch, setProductSearch] = useState("");
  const [productDropdownOpen, setProductDropdownOpen] = useState(false);
  const productDropdownRef = useRef<HTMLDivElement | null>(null);

  const [loadingRecipe, setLoadingRecipe] = useState(Boolean(initialProductId));
  const [rows, setRows] = useState<RecipeDraftRow[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const ingredientById = useMemo(
    () => new Map(ingredients.map((item) => [item.id, item])),
    [ingredients],
  );

  useEffect(() => {
    const handleMouseDown = (event: MouseEvent) => {
      if (
        productDropdownRef.current &&
        !productDropdownRef.current.contains(event.target as Node)
      ) {
        setProductDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleMouseDown);
    return () => document.removeEventListener("mousedown", handleMouseDown);
  }, []);

  const loadRecipeForProduct = async (productId: string) => {
    if (!productId) return;
    setLoadingRecipe(true);
    setError("");
    try {
      const recipe = await getProductRecipe(productId);
      setRows(
        recipe.items.map((item, idx) => ({
          key: Date.now() + idx,
          ingredientId: item.ingredientId,
          quantity: String(item.quantity),
          notes: item.notes ?? "",
        })),
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to load product recipe.",
      );
    } finally {
      setLoadingRecipe(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    getAdminProducts()
      .then((list) => {
        if (cancelled) return;
        const sorted = list
          .filter((item) => item.isAvailable)
          .sort((a, b) => a.name.localeCompare(b.name));
        setProducts(sorted);

        const targetId =
          (initialProductId && sorted.some((p) => p.id === initialProductId)
            ? initialProductId
            : sorted[0]?.id) ?? "";
        if (targetId) {
          const matched = sorted.find((p) => p.id === targetId);
          setSelectedProductId(targetId);
          if (matched) setProductSearch(matched.name);
          void getProductRecipe(targetId)
            .then((recipe) => {
              if (cancelled) return;
              setRows(
                recipe.items.map((item, idx) => ({
                  key: Date.now() + idx,
                  ingredientId: item.ingredientId,
                  quantity: String(item.quantity),
                  notes: item.notes ?? "",
                })),
              );
            })
            .catch((err) => {
              if (cancelled) return;
              setError(
                err instanceof ApiError
                  ? err.message
                  : "Failed to load product recipe.",
              );
            })
            .finally(() => {
              if (!cancelled) setLoadingRecipe(false);
            });
        } else {
          setLoadingRecipe(false);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof ApiError ? err.message : "Failed to load products.",
        );
        setLoadingRecipe(false);
      })
      .finally(() => {
        if (!cancelled) setLoadingProducts(false);
      });

    return () => {
      cancelled = true;
    };
  }, [initialProductId]);

  const selectedProduct = useMemo(
    () => products.find((item) => item.id === selectedProductId) ?? null,
    [products, selectedProductId],
  );

  const filteredProducts = useMemo(() => {
    const query = productSearch.trim().toLowerCase();
    if (
      !query ||
      (selectedProduct && query === selectedProduct.name.toLowerCase())
    ) {
      return products;
    }
    return products.filter(
      (item) =>
        item.name.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query),
    );
  }, [products, productSearch, selectedProduct]);

  const addRow = () => {
    const usedIds = new Set(rows.map((r) => r.ingredientId));
    const nextIngredient =
      ingredients.find((ing) => !usedIds.has(ing.id)) ?? ingredients[0];
    setRows((prev) => [
      ...prev,
      {
        key: Date.now() + Math.floor(Math.random() * 1000),
        ingredientId: nextIngredient?.id ?? "",
        quantity: "1",
        notes: "",
      },
    ]);
  };

  const removeRow = (key: number) => {
    setRows((prev) => prev.filter((row) => row.key !== key));
  };

  const totalEstimatedUnitCost = useMemo(() => {
    return roundCents(
      rows.reduce((sum, row) => {
        const ing = ingredientById.get(row.ingredientId);
        const qty = Number(row.quantity);
        if (!ing || !Number.isFinite(qty) || qty <= 0) return sum;
        return sum + qty * ing.currentUnitPrice;
      }, 0),
    );
  }, [rows, ingredientById]);

  const handleSelectProduct = (product: AdminProduct) => {
    setSelectedProductId(product.id);
    setProductSearch(product.name);
    setProductDropdownOpen(false);
    void loadRecipeForProduct(product.id);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");

    if (!selectedProductId) {
      setError("Select a product first.");
      return;
    }

    const seen = new Set<string>();
    const payloadItems: Array<{
      ingredientId: string;
      quantity: number;
      notes: string | null;
    }> = [];

    for (const row of rows) {
      if (!row.ingredientId) {
        setError("Choose an ingredient for every recipe row.");
        return;
      }
      if (seen.has(row.ingredientId)) {
        const dupName =
          ingredientById.get(row.ingredientId)?.name ?? "Selected ingredient";
        setError(`'${dupName}' is listed more than once in this recipe.`);
        return;
      }
      seen.add(row.ingredientId);

      const qty = Number(row.quantity);
      if (!Number.isFinite(qty) || qty <= 0) {
        setError("Every ingredient quantity must be a positive number.");
        return;
      }

      payloadItems.push({
        ingredientId: row.ingredientId,
        quantity: qty,
        notes: row.notes.trim() || null,
      });
    }

    setSubmitting(true);
    try {
      const saved = await saveProductRecipe(selectedProductId, {
        items: payloadItems,
      });
      onSaved(saved);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to save product recipe.",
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
      aria-labelledby="recipe-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-outline-variant/60 bg-surface-container-lowest shadow-xl">
        <div className="flex items-center justify-between border-b border-outline-variant/50 px-6 py-4">
          <div>
            <h2
              id="recipe-modal-title"
              className="font-headline text-2xl font-bold text-on-surface"
            >
              Configure Product Recipes
            </h2>
            <p className="text-xs text-on-surface-variant">
              Set ingredients required per 1 unit of a standard product for FIFO
              cost estimation and automatic reservation on order confirmation.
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

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex-1 space-y-4 overflow-y-auto p-6"
        >
          {error && (
            <div className="rounded-lg border border-error/40 bg-error-container px-4 py-2.5 text-sm font-bold text-[#93000A]">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold text-on-surface-variant">
              Standard Product *
            </label>
            <div ref={productDropdownRef} className="relative">
              <input
                type="text"
                value={productSearch}
                onFocus={() => setProductDropdownOpen(true)}
                onChange={(e) => {
                  setProductSearch(e.target.value);
                  setProductDropdownOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setProductDropdownOpen(false);
                  }
                }}
                placeholder={
                  loadingProducts
                    ? "Loading available products..."
                    : "Search available product by name..."
                }
                className="w-full rounded-lg border border-outline-variant bg-surface py-2 pl-3.5 pr-10 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
              <button
                type="button"
                aria-label="Toggle product list"
                onClick={() => setProductDropdownOpen((prev) => !prev)}
                className="absolute inset-y-0 right-1.5 flex items-center rounded p-1 text-on-surface-variant hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[18px]">
                  {productDropdownOpen ? "expand_less" : "expand_more"}
                </span>
              </button>

              {productDropdownOpen && (
                <div className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-outline-variant bg-surface-container-lowest py-1 shadow-lg">
                  {loadingProducts ? (
                    <p className="px-3 py-2 text-xs text-on-surface-variant">
                      Loading available products...
                    </p>
                  ) : filteredProducts.length === 0 ? (
                    <p className="px-3 py-2 text-xs text-on-surface-variant">
                      No matching available products found.
                    </p>
                  ) : (
                    filteredProducts.map((product) => {
                      const isSelected = product.id === selectedProductId;
                      return (
                        <button
                          key={product.id}
                          type="button"
                          onClick={() => handleSelectProduct(product)}
                          className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors hover:bg-surface-container ${
                            isSelected
                              ? "bg-primary/10 text-primary"
                              : "text-on-surface"
                          }`}
                        >
                          <span className="font-bold">{product.name}</span>
                          <span className="text-[11px] text-on-surface-variant">
                            {product.category} · {product.unit}
                            {typeof product.recipeItemCount === "number"
                              ? ` · ${product.recipeItemCount} item(s)`
                              : ""}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
            {selectedProduct && (
              <p className="mt-1 text-[11px] text-on-surface-variant">
                Quantities below apply to{" "}
                <span className="font-bold">1 {selectedProduct.unit}</span> of{" "}
                {selectedProduct.name} (selling price{" "}
                {formatLKR(selectedProduct.sellingPrice)}).
              </p>
            )}
          </div>

          <div className="space-y-3 rounded-xl border border-outline-variant/40 bg-surface-container-low p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-on-surface">
                Recipe Ingredients ({rows.length})
              </p>
              <button
                type="button"
                onClick={addRow}
                disabled={ingredients.length === 0 || loadingRecipe}
                className="inline-flex items-center gap-1 rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-1 text-xs font-bold text-primary hover:bg-surface-container disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[15px]">
                  add
                </span>
                Add Ingredient
              </button>
            </div>

            {loadingRecipe ? (
              <p className="py-4 text-center text-xs text-on-surface-variant">
                Loading recipe...
              </p>
            ) : rows.length === 0 ? (
              <p className="py-4 text-center text-xs text-on-surface-variant">
                No ingredients configured yet for this product. Click{" "}
                <span className="font-bold">Add Ingredient</span> to build its
                recipe.
              </p>
            ) : (
              <div className="space-y-2.5">
                {rows.map((row) => {
                  const ing = ingredientById.get(row.ingredientId);
                  const qtyNum = Number(row.quantity);
                  const lineCost =
                    ing && Number.isFinite(qtyNum) && qtyNum > 0
                      ? roundCents(qtyNum * ing.currentUnitPrice)
                      : 0;

                  return (
                    <div
                      key={row.key}
                      className="grid grid-cols-1 gap-2 rounded-lg border border-outline-variant/40 bg-surface-container-lowest p-3 sm:grid-cols-12 sm:items-center"
                    >
                      <div className="sm:col-span-5">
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
                          className="w-full rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs text-on-surface"
                        >
                          {ingredients.map((option) => (
                            <option key={option.id} value={option.id}>
                              {option.name} ({option.unit} ·{" "}
                              {formatQty(option.availableStock)} avail.)
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-3">
                        <div className="flex items-center gap-1">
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
                            className="w-full rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-right text-xs tabular-nums text-on-surface"
                            required
                          />
                          <span className="shrink-0 text-[11px] font-bold text-on-surface-variant">
                            {ing?.unit ?? ""}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 sm:col-span-4">
                        <span className="text-xs font-bold tabular-nums text-on-surface-variant">
                          ~{formatLKR(lineCost)}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeRow(row.key)}
                          aria-label="Remove recipe row"
                          className="rounded-full p-1 text-on-surface-variant hover:bg-error-container hover:text-[#93000A]"
                        >
                          <span className="material-symbols-outlined text-[16px]">
                            delete
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between rounded-xl border border-secondary/40 bg-secondary-container/40 px-4 py-3 text-xs text-[#536647]">
            <span className="font-bold">
              Estimated Ingredient Cost per Unit
            </span>
            <span className="font-headline text-lg font-bold tabular-nums">
              {formatLKR(totalEstimatedUnitCost)}
            </span>
          </div>

          <div className="flex justify-end gap-3 border-t border-outline-variant/40 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-outline-variant bg-surface-container-low px-4 py-2 text-sm font-bold text-on-surface-variant hover:bg-surface-container"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedProductId || loadingRecipe}
              className="rounded-full bg-primary px-5 py-2 text-sm font-bold text-white hover:bg-primary-container disabled:opacity-60"
            >
              {submitting ? "Saving..." : "Save Recipe"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function ProductRecipeModal({
  open,
  ingredients,
  initialProductId,
  onClose,
  onSaved,
}: ProductRecipeModalProps) {
  if (!open) return null;
  return (
    <ProductRecipeModalInner
      key={initialProductId ?? "default-recipe-modal"}
      ingredients={ingredients}
      initialProductId={initialProductId}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}
