"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import LowStockAlerts from "@/components/admin/LowStockAlerts";
import AvailabilityAndReservePanel from "@/components/admin/inventory/AvailabilityAndReservePanel";
import IngredientBatchesDrawer from "@/components/admin/inventory/IngredientBatchesDrawer";
import IngredientModal from "@/components/admin/inventory/IngredientModal";
import OrderInventoryCards from "@/components/admin/inventory/OrderInventoryCards";
import ProductRecipeModal from "@/components/admin/inventory/ProductRecipeModal";
import PurchaseBatchModal from "@/components/admin/inventory/PurchaseBatchModal";
import RecordUsageModal from "@/components/admin/inventory/RecordUsageModal";
import {
  formatBatchCode,
  formatDate,
  formatDateTime,
  formatLKR,
  formatQty,
} from "@/components/admin/inventory/formatters";
import { ApiError } from "@/lib/api/client";
import {
  getIngredients,
  getLowStockAlerts,
  getOrdersForInventory,
  getOrdersInventoryTracking,
  getPurchaseBatches,
  getStockMovements,
} from "@/lib/api/inventory";
import type {
  IngredientSummary,
  InventoryOrderOption,
  LowStockAlertsResponse,
  OrderInventoryCard,
  StockBatchSummary,
  StockMovementItem,
  StockMovementType,
} from "@/types/inventory";

type PageTab =
  | "overview"
  | "batches"
  | "order-deductions"
  | "fifo-reserve"
  | "movements";
type StockFilter = "all" | "low" | "healthy";

const MOVEMENT_BADGE_CLASSES: Record<StockMovementType, string> = {
  PURCHASE: "bg-secondary-container text-[#536647]",
  RESERVE: "bg-surface-variant text-on-surface-variant",
  RELEASE_RESERVATION: "bg-surface-container-high text-on-surface",
  DEDUCT_USAGE: "bg-primary/15 text-primary",
  ADJUSTMENT: "bg-surface-container text-on-surface-variant",
  WASTAGE: "bg-error-container text-[#93000A]",
};

export default function InventoryDashboard() {
  const [activeTab, setActiveTab] = useState<PageTab>("overview");
  const [ingredients, setIngredients] = useState<IngredientSummary[]>([]);
  const [batches, setBatches] = useState<StockBatchSummary[]>([]);
  const [alertsData, setAlertsData] = useState<LowStockAlertsResponse>({
    summary: { totalAlerts: 0, outOfStockCount: 0, lowStockCount: 0 },
    alerts: [],
  });
  const [movements, setMovements] = useState<StockMovementItem[]>([]);
  const [orders, setOrders] = useState<InventoryOrderOption[]>([]);
  const [trackedOrders, setTrackedOrders] = useState<OrderInventoryCard[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  // Overview table filters
  const [stockFilter, setStockFilter] = useState<StockFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Batches tab filters
  const [batchIngredientFilter, setBatchIngredientFilter] = useState("");
  const [includeDepletedBatches, setIncludeDepletedBatches] = useState(false);

  // Movements tab filters
  const [movementIngredientFilter, setMovementIngredientFilter] = useState("");
  const [movementTypeFilter, setMovementTypeFilter] = useState<
    StockMovementType | ""
  >("");

  // Modals & Drawer state
  const [ingredientModalOpen, setIngredientModalOpen] = useState(false);
  const [editingIngredient, setEditingIngredient] =
    useState<IngredientSummary | null>(null);
  const [purchaseModalOpen, setPurchaseModalOpen] = useState(false);
  const [purchaseIngredientId, setPurchaseIngredientId] = useState<
    string | null
  >(null);
  const [usageModalOpen, setUsageModalOpen] = useState(false);
  const [usageIngredientId, setUsageIngredientId] = useState<string | null>(
    null,
  );
  const [drawerIngredientId, setDrawerIngredientId] = useState<string | null>(
    null,
  );
  const [recipeModalOpen, setRecipeModalOpen] = useState(false);
  const [recipeInitialProductId, setRecipeInitialProductId] = useState<
    string | null
  >(null);
  const [productRefreshKey, setProductRefreshKey] = useState(0);

  const fetchInventoryData = useCallback(
    async (options?: {
      withDepletedBatches?: boolean;
      movIngredientId?: string;
      movType?: StockMovementType | "";
    }) => {
      const showDepleted =
        options?.withDepletedBatches ?? includeDepletedBatches;
      const movIngId = options?.movIngredientId ?? movementIngredientFilter;
      const movType = options?.movType ?? movementTypeFilter;

      const [ingList, batchList, alertsRes, movementList, orderList, trackedList] =
        await Promise.all([
          getIngredients(),
          getPurchaseBatches({ includeDepleted: showDepleted }),
          getLowStockAlerts(),
          getStockMovements({
            ingredientId: movIngId || undefined,
            type: movType || undefined,
            limit: 60,
          }),
          getOrdersForInventory(50).catch(() => []),
          getOrdersInventoryTracking().catch(() => []),
        ]);

      setIngredients(ingList);
      setBatches(batchList);
      setAlertsData(alertsRes);
      setMovements(movementList);
      setOrders(orderList);
      setTrackedOrders(trackedList);
    },
    [includeDepletedBatches, movementIngredientFilter, movementTypeFilter],
  );

  useEffect(() => {
    let mounted = true;

    const loadInitial = async () => {
      try {
        const [ingList, batchList, alertsRes, movementList, orderList, trackedList] =
          await Promise.all([
            getIngredients(),
            getPurchaseBatches({ includeDepleted: false }),
            getLowStockAlerts(),
            getStockMovements({ limit: 60 }),
            getOrdersForInventory(50).catch(() => []),
            getOrdersInventoryTracking().catch(() => []),
          ]);
        if (!mounted) return;
        setIngredients(ingList);
        setBatches(batchList);
        setAlertsData(alertsRes);
        setMovements(movementList);
        setOrders(orderList);
        setTrackedOrders(trackedList);
        setLoadingOrders(false);
        setError("");
      } catch (err) {
        if (!mounted) return;
        setError(
          err instanceof ApiError
            ? err.message
            : "Failed to load inventory data.",
        );
        setLoadingOrders(false);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    void loadInitial();
    return () => {
      mounted = false;
    };
  }, []);

  const refreshAll = async (successMessage?: string) => {
    if (successMessage) setToast(successMessage);
    setError("");
    try {
      await fetchInventoryData();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to refresh inventory data.",
      );
    }
  };

  const handleToggleIncludeDepleted = async (checked: boolean) => {
    setIncludeDepletedBatches(checked);
    try {
      const batchList = await getPurchaseBatches({ includeDepleted: checked });
      setBatches(batchList);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to load purchase batches.",
      );
    }
  };

  const handleMovementFilterChange = async (
    nextIngredientId: string,
    nextType: StockMovementType | "",
  ) => {
    setMovementIngredientFilter(nextIngredientId);
    setMovementTypeFilter(nextType);
    try {
      const movementList = await getStockMovements({
        ingredientId: nextIngredientId || undefined,
        type: nextType || undefined,
        limit: 60,
      });
      setMovements(movementList);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to filter stock movements.",
      );
    }
  };

  // Latest active batch per ingredient for the Stitch "Ingredient & Latest Batch" column
  const latestBatchByIngredient = useMemo(() => {
    const map = new Map<string, StockBatchSummary>();
    for (const batch of batches) {
      if (batch.status === "DEPLETED") continue;
      const existing = map.get(batch.ingredientId);
      if (
        !existing ||
        new Date(batch.purchaseDate).getTime() >=
          new Date(existing.purchaseDate).getTime()
      ) {
        map.set(batch.ingredientId, batch);
      }
    }
    return map;
  }, [batches]);

  const reservedValueLkr = useMemo(
    () =>
      ingredients.reduce(
        (sum, item) => sum + item.reservedStock * item.currentUnitPrice,
        0,
      ),
    [ingredients],
  );

  const reservedItemCount = useMemo(
    () => ingredients.filter((item) => item.reservedStock > 0).length,
    [ingredients],
  );

  const lowStockCount = useMemo(
    () => ingredients.filter((item) => item.isLowStock).length,
    [ingredients],
  );

  const healthyCount = ingredients.length - lowStockCount;

  const filteredIngredients = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return ingredients.filter((item) => {
      if (stockFilter === "low" && !item.isLowStock) return false;
      if (stockFilter === "healthy" && item.isLowStock) return false;
      if (!query) return true;
      return (
        item.name.toLowerCase().includes(query) ||
        (item.preferredSupplier?.toLowerCase().includes(query) ?? false) ||
        item.unit.toLowerCase().includes(query)
      );
    });
  }, [ingredients, stockFilter, searchQuery]);

  const filteredBatches = useMemo(() => {
    if (!batchIngredientFilter) return batches;
    return batches.filter((b) => b.ingredientId === batchIngredientFilter);
  }, [batches, batchIngredientFilter]);

  const openPurchaseFor = (ingredientId: string | null = null) => {
    setPurchaseIngredientId(ingredientId);
    setPurchaseModalOpen(true);
  };

  const openUsageFor = (ingredientId: string | null = null) => {
    setUsageIngredientId(ingredientId);
    setUsageModalOpen(true);
  };

  const openNewIngredient = () => {
    setEditingIngredient(null);
    setIngredientModalOpen(true);
  };

  const openEditIngredient = (ingredient: IngredientSummary) => {
    setEditingIngredient(ingredient);
    setIngredientModalOpen(true);
  };

  const openProductRecipes = (productId: string | null = null) => {
    setRecipeInitialProductId(productId);
    setRecipeModalOpen(true);
  };

  return (
    <div className="flex min-h-screen flex-col">
      <main className="flex flex-1 flex-col gap-6 p-6 sm:p-8 lg:p-10">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-headline text-3xl font-bold tracking-tight text-on-surface sm:text-4xl">
              Ingredient Inventory &amp; Batches
            </h1>
            <p className="mt-2 text-sm text-on-surface-variant">
              Manage ingredients, FIFO purchase batches, product recipes, and
              order stock deductions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={openNewIngredient}
              className="hidden items-center gap-1 rounded-full border border-outline-variant bg-surface-container-lowest px-4 py-2 font-label text-sm font-bold text-on-surface transition-colors hover:bg-surface-container sm:inline-flex"
            >
              <span
                className="material-symbols-outlined text-[18px]"
                aria-hidden="true"
              >
                add
              </span>
              New Ingredient
            </button>

            <button
              type="button"
              onClick={() => openProductRecipes(null)}
              className="hidden items-center gap-1 rounded-full border border-outline-variant bg-surface-container-lowest px-4 py-2 font-label text-sm font-bold text-on-surface transition-colors hover:bg-surface-container sm:inline-flex"
            >
              <span
                className="material-symbols-outlined text-[18px]"
                aria-hidden="true"
              >
                receipt_long
              </span>
              Product Recipes
            </button>

            <button
              type="button"
              onClick={() => openUsageFor(null)}
              className="rounded-full border border-outline-variant bg-surface-container-low px-4 py-2 font-label text-sm font-bold text-primary transition-colors hover:bg-surface-container"
            >
              Record Usage
            </button>

            <button
              type="button"
              onClick={() => openPurchaseFor(null)}
              className="inline-flex items-center gap-1 rounded-full bg-primary px-5 py-2 font-label text-sm font-bold text-white transition-colors hover:bg-primary-container"
            >
              <span
                className="material-symbols-outlined text-[18px]"
                aria-hidden="true"
              >
                add
              </span>
              Add Purchase Batch
            </button>
          </div>
        </header>

        {/* Feedback Banner */}
        {toast && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-secondary/40 bg-secondary-container/60 px-4 py-3 text-sm font-bold text-[#536647]">
            <span>{toast}</span>
            <button
              type="button"
              onClick={() => setToast("")}
              className="text-xs underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {error && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-error/40 bg-error-container px-4 py-3 text-sm font-bold text-[#93000A]">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void refreshAll()}
              className="rounded-full bg-white/70 px-3 py-1 text-xs font-bold text-[#93000A] hover:bg-white"
            >
              Retry
            </button>
          </div>
        )}

        {/* Stitch 3-Card Stock Summary Strip */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-lg border border-outline-variant/40 bg-surface-container-lowest p-4">
            <span className="font-label text-xs font-bold text-on-surface-variant">
              Tracked Ingredients
            </span>
            <p className="mt-1 font-headline text-[28px] font-semibold leading-9 tabular-nums text-on-surface">
              {ingredients.length} {ingredients.length === 1 ? "Item" : "Items"}
            </p>
            <p className="mt-0.5 text-xs text-on-surface-variant">
              {batches.filter((b) => b.status !== "DEPLETED").length} active
              FIFO batches
            </p>
          </div>

          <div className="rounded-lg border border-outline-variant/40 bg-surface-container-lowest p-4">
            <span className="font-label text-xs font-bold text-on-surface-variant">
              Reserved for Upcoming Orders
            </span>
            <p className="mt-1 font-headline text-[28px] font-semibold leading-9 tabular-nums text-primary">
              {formatLKR(reservedValueLkr)}
            </p>
            <p className="mt-0.5 text-xs text-on-surface-variant">
              Across {reservedItemCount} reserved ingredient(s)
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setActiveTab("overview");
              setStockFilter("low");
            }}
            className="rounded-lg border border-error/40 bg-error-container/50 p-4 text-left transition-colors hover:bg-error-container/70"
          >
            <span className="font-label text-xs font-bold text-error">
              Low-Stock Alerts
            </span>
            <p className="mt-1 font-headline text-[28px] font-semibold leading-9 tabular-nums text-error">
              {alertsData.summary.totalAlerts} Need Restock
            </p>
            <p className="mt-0.5 text-xs text-[#93000A]">
              {alertsData.summary.outOfStockCount} critical Â·{" "}
              {alertsData.summary.lowStockCount} low stock
            </p>
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "overview", label: "Inventory & Batches", icon: "inventory_2" },
                { id: "batches", label: "FIFO Purchase Batches", icon: "layers" },
                {
                  id: "order-deductions",
                  label: `Order Deductions (${trackedOrders.length})`,
                  icon: "receipt",
                },
                {
                  id: "fifo-reserve",
                  label: "FIFO Cost & Reservations",
                  icon: "calculate",
                },
                { id: "movements", label: "Stock Movements", icon: "history" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
                  activeTab === tab.id
                    ? "bg-primary text-white"
                    : "border border-outline-variant/50 bg-surface-container-low text-on-surface-variant hover:bg-surface-container"
                }`}
              >
                <span
                  className="material-symbols-outlined text-[16px]"
                  aria-hidden="true"
                >
                  {tab.icon}
                </span>
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={openNewIngredient}
            className="inline-flex items-center gap-1 rounded-full border border-outline-variant bg-surface-container-lowest px-3.5 py-1.5 text-xs font-bold text-primary sm:hidden"
          >
            <span className="material-symbols-outlined text-[16px]">add</span>
            New Ingredient
          </button>
        </div>

        {loading ? (
          <div className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-10 text-center text-sm text-on-surface-variant">
            Loading ingredient inventory and FIFO batches...
          </div>
        ) : (
          <>
            {/* Tab 1: Stitch Inventory & Batches */}
            {activeTab === "overview" && (
              <div className="flex flex-col gap-6">
                {alertsData.alerts.length > 0 && (
                  <LowStockAlerts
                    alerts={alertsData.alerts}
                    onLogPurchase={(id) => openPurchaseFor(id)}
                  />
                )}

                {/* Filter & Search Bar */}
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setStockFilter("all")}
                      className={`rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
                        stockFilter === "all"
                          ? "bg-primary text-white"
                          : "bg-surface-container-low text-on-surface-variant hover:bg-surface-container"
                      }`}
                    >
                      All ({ingredients.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setStockFilter("low")}
                      className={`rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
                        stockFilter === "low"
                          ? "bg-primary text-white"
                          : "bg-surface-container-low text-on-surface-variant hover:bg-surface-container"
                      }`}
                    >
                      Low Stock ({lowStockCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setStockFilter("healthy")}
                      className={`rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
                        stockFilter === "healthy"
                          ? "bg-primary text-white"
                          : "bg-surface-container-low text-on-surface-variant hover:bg-surface-container"
                      }`}
                    >
                      Healthy ({healthyCount})
                    </button>
                  </div>

                  <label className="relative flex w-full items-center sm:w-64">
                    <span
                      className="material-symbols-outlined absolute left-3.5 text-[18px] text-on-surface-variant"
                      aria-hidden="true"
                    >
                      search
                    </span>
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter ingredients or supplier..."
                      className="w-full rounded-full border border-outline-variant bg-surface-container-lowest py-2 pl-10 pr-4 text-sm text-on-surface focus:border-primary focus:outline-none"
                    />
                  </label>
                </div>

                {/* Stitch Inventory Batches Table */}
                <section className="overflow-hidden rounded-xl border border-outline-variant/40 bg-surface-container-lowest shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-outline-variant/50 bg-surface-container-low font-label text-xs font-bold text-on-surface-variant">
                          <th className="px-4 py-3.5">
                            Ingredient &amp; Latest Batch
                          </th>
                          <th className="px-4 py-3.5">Unit Price (LKR)</th>
                          <th className="px-4 py-3.5">Available Qty</th>
                          <th className="px-4 py-3.5">Reserved</th>
                          <th className="px-4 py-3.5">Status</th>
                          <th className="px-4 py-3.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant/30 text-sm">
                        {filteredIngredients.length === 0 ? (
                          <tr>
                            <td
                              colSpan={6}
                              className="px-4 py-8 text-center text-on-surface-variant"
                            >
                              {ingredients.length === 0
                                ? "No ingredients yet. Click 'New Ingredient' to add your first kitchen ingredient."
                                : "No ingredients match your current filter."}
                            </td>
                          </tr>
                        ) : (
                          filteredIngredients.map((item) => {
                            const latestBatch = latestBatchByIngredient.get(
                              item.id,
                            );
                            const isCritical =
                              item.alertLevel === "OUT_OF_STOCK";
                            const isLow = item.alertLevel === "LOW_STOCK";

                            return (
                              <tr
                                key={item.id}
                                className="transition-colors hover:bg-surface-container-low/40"
                              >
                                <td className="px-4 py-3.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDrawerIngredientId(item.id)
                                    }
                                    className="text-left group"
                                  >
                                    <p className="font-title text-base font-bold text-on-surface group-hover:text-primary group-hover:underline">
                                      {item.name}
                                    </p>
                                    <p className="font-admin-mono text-sm text-on-surface-variant">
                                      {latestBatch
                                        ? `${formatBatchCode(latestBatch.id, latestBatch.purchaseDate)} Â· ${item.activeBatchCount} active`
                                        : "No active batch"}
                                    </p>
                                  </button>
                                </td>

                                <td className="px-4 py-3.5 tabular-nums text-on-surface">
                                  {formatLKR(item.currentUnitPrice)} /{" "}
                                  {item.unit}
                                </td>

                                <td
                                  className={`px-4 py-3.5 font-title text-base font-bold tabular-nums ${
                                    isCritical
                                      ? "text-error"
                                      : "text-on-surface"
                                  }`}
                                >
                                  {formatQty(item.availableStock)} {item.unit}
                                </td>

                                <td className="px-4 py-3.5 tabular-nums text-on-surface">
                                  {formatQty(item.reservedStock)} {item.unit}
                                </td>

                                <td className="px-4 py-3.5">
                                  {isCritical ? (
                                    <span className="rounded-full bg-error-container px-2.5 py-1 text-xs font-bold text-[#93000A]">
                                      Critical Low
                                    </span>
                                  ) : isLow ? (
                                    <span className="rounded-full bg-surface-variant px-2.5 py-1 text-xs font-bold text-on-surface-variant">
                                      Low Stock
                                    </span>
                                  ) : (
                                    <span className="rounded-full bg-secondary-container px-2.5 py-1 text-xs font-bold text-[#536647]">
                                      Healthy
                                    </span>
                                  )}
                                </td>

                                <td className="px-4 py-3.5 text-right">
                                  <div className="inline-flex items-center gap-2">
                                    {item.isLowStock ? (
                                      <button
                                        type="button"
                                        onClick={() => openPurchaseFor(item.id)}
                                        className="font-label text-xs font-bold text-primary hover:underline"
                                      >
                                        Log Purchase
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => openUsageFor(item.id)}
                                        className="font-label text-xs font-bold text-primary hover:underline"
                                      >
                                        Record Usage
                                      </button>
                                    )}

                                    <button
                                      type="button"
                                      onClick={() =>
                                        setDrawerIngredientId(item.id)
                                      }
                                      aria-label={`View batches for ${item.name}`}
                                      title="View FIFO batches"
                                      className="rounded-full p-1.5 text-on-surface-variant hover:bg-surface-container-low hover:text-primary"
                                    >
                                      <span className="material-symbols-outlined text-[18px]">
                                        layers
                                      </span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => openEditIngredient(item)}
                                      aria-label={`Edit ${item.name}`}
                                      title="Edit ingredient"
                                      className="rounded-full p-1.5 text-on-surface-variant hover:bg-surface-container-low hover:text-primary"
                                    >
                                      <span className="material-symbols-outlined text-[18px]">
                                        edit
                                      </span>
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            )}

            {/* Tab 2: All FIFO Purchase Batches */}
            {activeTab === "batches" && (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <select
                      value={batchIngredientFilter}
                      onChange={(e) => setBatchIngredientFilter(e.target.value)}
                      className="rounded-full border border-outline-variant bg-surface-container-lowest px-4 py-2 text-xs font-bold text-on-surface"
                    >
                      <option value="">All Ingredients</option>
                      {ingredients.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>

                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-on-surface-variant">
                      <input
                        type="checkbox"
                        checked={includeDepletedBatches}
                        onChange={(e) =>
                          void handleToggleIncludeDepleted(e.target.checked)
                        }
                        className="rounded border-outline-variant text-primary focus:ring-primary"
                      />
                      Show depleted batches
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      openPurchaseFor(batchIngredientFilter || null)
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-primary px-4 py-2 text-xs font-bold text-white hover:bg-primary-container"
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      add
                    </span>
                    Add Purchase Batch
                  </button>
                </div>

                <section className="overflow-hidden rounded-xl border border-outline-variant/40 bg-surface-container-lowest shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-outline-variant/50 bg-surface-container-low font-label text-xs font-bold text-on-surface-variant">
                          <th className="px-4 py-3.5">Batch (FIFO Order)</th>
                          <th className="px-4 py-3.5">Ingredient</th>
                          <th className="px-4 py-3.5">Purchase Date</th>
                          <th className="px-4 py-3.5">Supplier</th>
                          <th className="px-4 py-3.5">Unit Price</th>
                          <th className="px-4 py-3.5">Remaining / Bought</th>
                          <th className="px-4 py-3.5">Reserved</th>
                          <th className="px-4 py-3.5">Available</th>
                          <th className="px-4 py-3.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant/30 text-sm">
                        {filteredBatches.length === 0 ? (
                          <tr>
                            <td
                              colSpan={9}
                              className="px-4 py-8 text-center text-on-surface-variant"
                            >
                              No purchase batches found.
                            </td>
                          </tr>
                        ) : (
                          filteredBatches.map((batch) => (
                            <tr
                              key={batch.id}
                              className="hover:bg-surface-container-low/40"
                            >
                              <td className="px-4 py-3 font-admin-mono text-xs text-on-surface">
                                {formatBatchCode(batch.id, batch.purchaseDate)}
                              </td>
                              <td className="px-4 py-3 font-bold text-on-surface">
                                {batch.ingredientName ?? batch.ingredientId}
                              </td>
                              <td className="px-4 py-3 text-xs text-on-surface-variant">
                                {formatDate(batch.purchaseDate)}
                              </td>
                              <td className="px-4 py-3 text-xs text-on-surface-variant">
                                {batch.supplierName || "â€”"}
                              </td>
                              <td className="px-4 py-3 tabular-nums text-on-surface">
                                {formatLKR(batch.unitPrice)}
                              </td>
                              <td className="px-4 py-3 tabular-nums text-on-surface">
                                {formatQty(batch.quantityRemaining)} /{" "}
                                {formatQty(batch.quantity)} {batch.unit}
                              </td>
                              <td className="px-4 py-3 tabular-nums text-primary">
                                {formatQty(batch.quantityReserved)} {batch.unit}
                              </td>
                              <td className="px-4 py-3 font-bold tabular-nums text-[#536647]">
                                {formatQty(batch.quantityAvailable)}{" "}
                                {batch.unit}
                              </td>
                              <td className="px-4 py-3">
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
                                      ? "Reserved"
                                      : "Depleted"}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            )}

            {/* Tab 2b: Order Ingredient Deduction Cards */}
            {activeTab === "order-deductions" && (
              <OrderInventoryCards
                orders={trackedOrders}
                loading={loadingOrders}
                onRefresh={() => void refreshAll()}
              />
            )}

            {/* Tab 3: FIFO Cost & Reservations */}
            {activeTab === "fifo-reserve" && (
              <AvailabilityAndReservePanel
                ingredients={ingredients}
                orders={orders}
                loadingOrders={loadingOrders}
                productRefreshKey={productRefreshKey}
                onOpenProductRecipes={(pid) => openProductRecipes(pid ?? null)}
                onReserved={(res) => {
                  void refreshAll(
                    `Reserved FIFO batches for Order #${res.orderNumber}.`,
                  );
                }}
              />
            )}

            {/* Tab 4: Stock Movements Audit Log */}
            {activeTab === "movements" && (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <select
                      value={movementIngredientFilter}
                      onChange={(e) =>
                        void handleMovementFilterChange(
                          e.target.value,
                          movementTypeFilter,
                        )
                      }
                      className="rounded-full border border-outline-variant bg-surface-container-lowest px-4 py-2 text-xs font-bold text-on-surface"
                    >
                      <option value="">All Ingredients</option>
                      {ingredients.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>

                    <select
                      value={movementTypeFilter}
                      onChange={(e) =>
                        void handleMovementFilterChange(
                          movementIngredientFilter,
                          e.target.value as StockMovementType | "",
                        )
                      }
                      className="rounded-full border border-outline-variant bg-surface-container-lowest px-4 py-2 text-xs font-bold text-on-surface"
                    >
                      <option value="">All Movement Types</option>
                      <option value="PURCHASE">PURCHASE</option>
                      <option value="RESERVE">RESERVE</option>
                      <option value="RELEASE_RESERVATION">
                        RELEASE_RESERVATION
                      </option>
                      <option value="DEDUCT_USAGE">DEDUCT_USAGE</option>
                      <option value="ADJUSTMENT">ADJUSTMENT</option>
                      <option value="WASTAGE">WASTAGE</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => void refreshAll()}
                    className="inline-flex items-center gap-1 rounded-full border border-outline-variant bg-surface-container-low px-4 py-2 text-xs font-bold text-primary hover:bg-surface-container"
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      refresh
                    </span>
                    Refresh
                  </button>
                </div>

                <section className="overflow-hidden rounded-xl border border-outline-variant/40 bg-surface-container-lowest shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-outline-variant/50 bg-surface-container-low font-label text-xs font-bold text-on-surface-variant">
                          <th className="px-4 py-3.5">Date &amp; Time</th>
                          <th className="px-4 py-3.5">Ingredient</th>
                          <th className="px-4 py-3.5">Type</th>
                          <th className="px-4 py-3.5">Quantity</th>
                          <th className="px-4 py-3.5">Unit Price</th>
                          <th className="px-4 py-3.5">Batch / Order</th>
                          <th className="px-4 py-3.5">Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant/30 text-sm">
                        {movements.length === 0 ? (
                          <tr>
                            <td
                              colSpan={7}
                              className="px-4 py-8 text-center text-on-surface-variant"
                            >
                              No stock movements recorded yet.
                            </td>
                          </tr>
                        ) : (
                          movements.map((move) => (
                            <tr
                              key={move.id}
                              className="hover:bg-surface-container-low/40"
                            >
                              <td className="px-4 py-3 text-xs text-on-surface-variant">
                                {formatDateTime(move.createdAt)}
                              </td>
                              <td className="px-4 py-3 font-bold text-on-surface">
                                {move.ingredient.name}
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${MOVEMENT_BADGE_CLASSES[move.type]}`}
                                >
                                  {move.type}
                                </span>
                              </td>
                              <td className="px-4 py-3 font-bold tabular-nums text-on-surface">
                                {formatQty(move.quantity)}{" "}
                                {move.ingredient.unit}
                              </td>
                              <td className="px-4 py-3 tabular-nums text-xs text-on-surface-variant">
                                {move.unitPriceAtTime !== null
                                  ? formatLKR(move.unitPriceAtTime)
                                  : "â€”"}
                              </td>
                              <td className="px-4 py-3 text-xs text-on-surface-variant">
                                {move.stockPurchase
                                  ? formatBatchCode(
                                      move.stockPurchase.id,
                                      move.stockPurchase.purchaseDate,
                                    )
                                  : "â€”"}
                                {move.order
                                  ? ` Â· #${move.order.orderNumber}`
                                  : ""}
                              </td>
                              <td className="max-w-xs truncate px-4 py-3 text-xs text-on-surface-variant">
                                {move.notes || "â€”"}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            )}
          </>
        )}
      </main>

      {/* Modals & Batch Drawer */}
      <IngredientModal
        open={ingredientModalOpen}
        editingIngredient={editingIngredient}
        onClose={() => setIngredientModalOpen(false)}
        onSaved={(ingredient, mode) => {
          void refreshAll(
            mode === "created"
              ? `Added ingredient '${ingredient.name}'.`
              : `Updated ingredient '${ingredient.name}'.`,
          );
        }}
      />

      <PurchaseBatchModal
        open={purchaseModalOpen}
        ingredients={ingredients}
        initialIngredientId={purchaseIngredientId}
        onClose={() => setPurchaseModalOpen(false)}
        onPurchased={(response) => {
          void refreshAll(
            `Logged purchase batch (${formatQty(response.batch.quantity)} ${response.ingredient.unit} of ${response.ingredient.name}).`,
          );
        }}
      />

      <RecordUsageModal
        open={usageModalOpen}
        ingredients={ingredients}
        batches={batches}
        orders={orders}
        loadingOrders={loadingOrders}
        initialIngredientId={usageIngredientId}
        onClose={() => setUsageModalOpen(false)}
        onCompleted={(message) => {
          void refreshAll(message);
        }}
      />

      <ProductRecipeModal
        open={recipeModalOpen}
        ingredients={ingredients}
        initialProductId={recipeInitialProductId}
        onClose={() => setRecipeModalOpen(false)}
        onSaved={(recipe) => {
          setRecipeModalOpen(false);
          setProductRefreshKey((prev) => prev + 1);
          setToast(
            `Saved recipe for '${recipe.product.name}' (${recipe.items.length} ingredient(s)).`,
          );
        }}
      />

      <IngredientBatchesDrawer
        ingredientId={drawerIngredientId}
        onClose={() => setDrawerIngredientId(null)}
        onLogPurchase={(id) => {
          setDrawerIngredientId(null);
          openPurchaseFor(id);
        }}
        onRecordUsage={(id) => {
          setDrawerIngredientId(null);
          openUsageFor(id);
        }}
        onEditIngredient={(ing) => {
          setDrawerIngredientId(null);
          openEditIngredient(ing);
        }}
      />
    </div>
  );
}
