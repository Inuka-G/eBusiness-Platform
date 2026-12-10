"use client";

import { useCallback, useEffect, useState } from "react";
import { confirmOrder, getOrderDetails, listOrders } from "@/lib/api/orders";
import { formatLKR } from "@/lib/utils/currency";
import type { OrderDetails, OrderStatus, OrderSummary } from "@/types/order";

const statusOptions: { value: "PENDING_REVIEW" | "CONFIRMED" | "IN_PREPARATION" | "READY_FOR_DELIVERY" | "OUT_FOR_DELIVERY" | "DELIVERED" | "CANCELLED" | "ALL"; label: string }[] = [
  { value: "PENDING_REVIEW", label: "Pending review" },
  { value: "CONFIRMED", label: "Confirmed" },
  { value: "IN_PREPARATION", label: "In preparation" },
  { value: "READY_FOR_DELIVERY", label: "Ready for delivery" },
  { value: "OUT_FOR_DELIVERY", label: "Out for delivery" },
  { value: "DELIVERED", label: "Delivered" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "ALL", label: "All statuses" },
];

const statusLabel = (status: OrderStatus) =>
  status.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());

const deliveryLabel = (method: string) => {
  switch (method) {
    case "PICKME_FLASH": return "PickMe Flash";
    case "OWNER_DELIVERY": return "Owner delivery";
    case "PICKUP": return "Pickup";
    default: return method.replaceAll("_", " ");
  }
};

const formatDate = (value: string | null) => {
  if (!value) return "Not set";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not set"
    : new Intl.DateTimeFormat("en-LK", { dateStyle: "medium" }).format(date);
};

export default function AdminOrdersPage() {
  const [filter, setFilter] = useState<(typeof statusOptions)[number]["value"]>("PENDING_REVIEW");
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedOrder, setSelectedOrder] = useState<OrderDetails | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadOrders = async () => {
      setLoading(true);
      setRefreshing(refreshKey > 0);
      setError(null);
      try {
        const result = await listOrders({
          status: filter === "ALL" ? undefined : filter,
          orderType: "STANDARD",
          page: 1,
          pageSize: 50,
        });
        if (active) setOrders(result.items);
      } catch (loadError) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : "Could not load orders.");
          setOrders([]);
        }
      } finally {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    };
    void loadOrders();
    return () => { active = false; };
  }, [filter, refreshKey]);

  const openOrder = useCallback(async (orderId: string) => {
    setSelectedOrder(null);
    setDetailError(null);
    setDetailLoading(true);
    try {
      setSelectedOrder(await getOrderDetails(orderId));
    } catch (loadError) {
      setDetailError(loadError instanceof Error ? loadError.message : "Could not load order details.");
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const pendingCount = orders.filter((order) => order.status === "PENDING_REVIEW").length;

  const handleConfirmOrder = async () => {
    if (!selectedOrder || confirming) return;
    setConfirming(true);
    setConfirmError(null);
    try {
      const updated = await confirmOrder(selectedOrder.id);
      setSelectedOrder((current) => current
        ? { ...current, status: updated.status, confirmedAt: updated.confirmedAt }
        : current);
      setRefreshKey((value) => value + 1);
    } catch (confirmFailure) {
      setConfirmError(confirmFailure instanceof Error ? confirmFailure.message : "Could not confirm this order.");
    } finally {
      setConfirming(false);
    }
  };

  return (
    <main className="min-h-screen bg-surface px-4 py-8 text-on-surface sm:px-8 lg:px-10">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-tertiary">Kitchen management</p>
            <h1 className="mt-2 font-headline text-4xl font-bold">Standard orders</h1>
            <p className="mt-2 max-w-2xl text-sm text-on-surface-variant">
              Review customer orders, delivery details, and requested dates before confirming availability.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRefreshKey((value) => value + 1)}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-outline-variant px-4 py-2.5 text-sm font-bold text-on-surface hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-lg">refresh</span>
            {refreshing ? "Refreshing…" : "Refresh orders"}
          </button>
        </header>

        <section className="mb-6 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5 shadow-sm">
            <p className="text-sm font-semibold text-on-surface-variant">Orders awaiting review</p>
            <p className="mt-2 font-headline text-3xl font-bold">{filter === "PENDING_REVIEW" ? orders.length : pendingCount}</p>
          </div>
          <label className="grid gap-2 text-sm font-bold">
            Filter orders
            <select
              value={filter}
              onChange={(event) => setFilter(event.target.value as typeof filter)}
              className="min-w-52 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2.5 font-medium"
            >
              {statusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
        </section>

        {error && (
          <div role="alert" className="mb-5 rounded-lg border border-error/30 bg-error-container/40 px-4 py-3 text-sm text-on-error-container">
            {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-10 text-center text-sm text-on-surface-variant">
            Loading orders…
          </div>
        ) : !error && orders.length === 0 ? (
          <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-10 text-center shadow-sm">
            <span className="material-symbols-outlined text-4xl text-tertiary">receipt_long</span>
            <h2 className="mt-3 font-headline text-2xl font-bold">No {filter === "PENDING_REVIEW" ? "orders awaiting review" : "orders found"}</h2>
            <p className="mt-2 text-sm text-on-surface-variant">New standard orders will appear here after customers submit checkout.</p>
          </div>
        ) : (
          <div className="grid gap-4">
            {orders.map((order) => (
              <OrderCard key={order.id} order={order} onOpen={() => void openOrder(order.id)} />
            ))}
          </div>
        )}
      </div>

      {(detailLoading || detailError || selectedOrder) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="presentation">
          <section
            aria-label="Order details"
            aria-modal="true"
            role="dialog"
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-surface-container-lowest p-6 shadow-xl sm:p-8"
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-tertiary">Order details</p>
                <h2 className="mt-1 font-headline text-2xl font-bold">{selectedOrder?.orderNumber ?? "Loading order…"}</h2>
              </div>
              <button
                type="button"
                onClick={() => { setSelectedOrder(null); setDetailError(null); }}
                aria-label="Close order details"
                className="rounded-full p-2 text-on-surface-variant hover:bg-surface-container"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            {detailLoading && <p className="py-8 text-sm text-on-surface-variant">Loading order details…</p>}
            {detailError && <p role="alert" className="py-8 text-sm text-error">{detailError}</p>}
            {selectedOrder && (
              <>
                <OrderDetailPanel order={selectedOrder} />
                {confirmError && <p role="alert" className="mt-5 rounded-lg bg-error-container/40 px-4 py-3 text-sm text-error">{confirmError}</p>}
                {selectedOrder.status === "PENDING_REVIEW" && (
                  <div className="mt-6 flex flex-col items-end gap-3 border-t border-outline-variant/50 pt-5">
                    <p className="text-right text-xs text-on-surface-variant">
                      Ingredient stock is not checked automatically. Verify availability before confirming.
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleConfirmOrder()}
                      disabled={confirming}
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-5 py-3 text-sm font-bold text-white hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <span className="material-symbols-outlined text-lg">check_circle</span>
                      {confirming ? "Confirming order…" : "Confirm order"}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </main>
  );
}

function OrderCard({ order, onOpen }: { order: OrderSummary; onOpen: () => void }) {
  const payment = order.paymentRecords[0];
  return (
    <article className="grid gap-5 rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5 shadow-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-6">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-mono text-sm font-bold text-primary">{order.orderNumber}</h2>
          <span className="rounded-full bg-tertiary/15 px-3 py-1 text-xs font-bold text-tertiary">{statusLabel(order.status)}</span>
        </div>
        <p className="mt-3 text-lg font-bold">{order.customer.name || "Customer"}</p>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm text-on-surface-variant">
          <span>Requested: {formatDate(order.requestedDate ?? order.deliveryDate)}</span>
          <span>{deliveryLabel(order.deliveryMethod)}</span>
          {payment && <span>Payment: {payment.method.replaceAll("_", " ")}</span>}
        </div>
      </div>
      <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
        <p className="font-headline text-2xl font-bold">{formatLKR(Number(order.totalAmount))}</p>
        <button
          type="button"
          onClick={onOpen}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-white hover:bg-primary/90"
        >
          <span className="material-symbols-outlined text-lg">visibility</span>
          Review details
        </button>
      </div>
    </article>
  );
}

function OrderDetailPanel({ order }: { order: OrderDetails }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 rounded-xl bg-surface-container-low p-4 sm:grid-cols-2">
        <DetailField label="Status" value={statusLabel(order.status)} />
        <DetailField label="Customer" value={order.customer.name} />
        <DetailField label="Phone" value={order.deliveryPhone || order.customer.phone || "Not provided"} />
        <DetailField label="Requested delivery" value={formatDate(order.requestedDate ?? order.deliveryDate)} />
        <DetailField label="Delivery method" value={deliveryLabel(order.deliveryMethod)} />
        <DetailField label="Delivery address" value={order.deliveryAddress || "Not provided"} />
      </div>

      <section>
        <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-on-surface-variant">Items</h3>
        <div className="divide-y divide-outline-variant/40 rounded-xl border border-outline-variant/50">
          {order.items.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="font-semibold">{item.quantity} × {item.itemName}</p>
                {item.notes && <p className="mt-1 text-sm text-on-surface-variant">{item.notes}</p>}
              </div>
              <p className="font-semibold">{formatLKR(Number(item.subtotal))}</p>
            </div>
          ))}
          <div className="space-y-2 p-4 text-sm">
            <AmountRow label="Subtotal" value={order.subtotal} />
            <AmountRow label="Delivery fee" value={order.deliveryFee} />
            <AmountRow label="Total" value={order.totalAmount} strong />
          </div>
        </div>
      </section>

      {(order.deliveryNotes || order.customerNotes) && (
        <section className="grid gap-4 sm:grid-cols-2">
          {order.deliveryNotes && <DetailField label="Delivery instructions" value={order.deliveryNotes} />}
          {order.customerNotes && <DetailField label="Customer note" value={order.customerNotes} />}
        </section>
      )}

      <section>
        <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-on-surface-variant">Payment preference</h3>
        {order.paymentRecords.length === 0 ? (
          <p className="text-sm text-on-surface-variant">No payment preference recorded.</p>
        ) : (
          <ul className="space-y-2">
            {order.paymentRecords.map((payment, index) => (
              <li key={`${payment.method}-${index}`} className="flex flex-wrap justify-between gap-3 rounded-lg border border-outline-variant/50 p-3 text-sm">
                <span>{payment.method.replaceAll("_", " ")} · {payment.status.replaceAll("_", " ")}</span>
                <span>{formatLKR(Number(payment.amount))}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">{label}</p>
      <p className="mt-1 whitespace-pre-wrap break-words text-sm font-medium">{value}</p>
    </div>
  );
}

function AmountRow({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 ${strong ? "border-t border-outline-variant/50 pt-2 font-bold text-on-surface" : "text-on-surface-variant"}`}>
      <span>{label}</span>
      <span>{formatLKR(Number(value))}</span>
    </div>
  );
}
