"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { listCustomerPaymentOrders } from "@/lib/api/payments";
import { ApiError } from "@/lib/api/client";
import { formatLKR } from "@/lib/utils/currency";
import type { CustomerCheckoutOrderSummary } from "@/types/payment";

const statusLabel = (status: string) =>
  status.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());

export default function CustomerOrdersPage() {
  const [orders, setOrders] = useState<CustomerCheckoutOrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [paymentFilter, setPaymentFilter] = useState("ALL");

  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase();
    return orders.filter((order) =>
      (!query || order.orderNumber.toLowerCase().includes(query)) &&
      (statusFilter === "ALL" || order.orderStatus === statusFilter) &&
      (typeFilter === "ALL" || order.orderType === typeFilter) &&
      (paymentFilter === "ALL" || order.paymentStatus === paymentFilter),
    );
  }, [orders, search, statusFilter, typeFilter, paymentFilter]);

  const loadOrders = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      setOrders(await listCustomerPaymentOrders());
    } catch (loadError) {
      setOrders([]);
      setError(
        loadError instanceof ApiError && loadError.status === 401
          ? "Sign in with the same phone number you used to place the order to view its status."
          : loadError instanceof Error
            ? loadError.message
            : "Could not load your orders. Please try again.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => void loadOrders(), 0);
    const interval = window.setInterval(() => void loadOrders(true), 30_000);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(interval);
    };
  }, [loadOrders]);

  return (
    <main className="mx-auto max-w-5xl py-4 text-on-surface">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-tertiary">Your account</p>
          <h1 className="mt-2 font-headline text-4xl font-bold">Your orders</h1>
          <p className="mt-2 text-sm text-on-surface-variant">
            Check Hasi&apos;s review and return here when your order is ready for payment.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOrders(true)}
          disabled={loading || refreshing}
          className="rounded-lg border border-outline-variant px-4 py-2.5 text-sm font-bold hover:bg-surface-container disabled:opacity-60"
        >
          {refreshing ? "Refreshing…" : "Refresh orders"}
        </button>
      </header>

      {error && (
        <section role="alert" className="mb-5 rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-5 text-sm">
          <p>{error}</p>
          {error.startsWith("Sign in") && (
            <Link href="/login?redirect=/orders" className="mt-3 inline-flex rounded-lg bg-primary px-4 py-2 font-bold text-white">
              Sign in with phone OTP
            </Link>
          )}
        </section>
      )}

      {loading ? (
        <p role="status" className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-8 text-center text-sm text-on-surface-variant">
          Loading your orders…
        </p>
      ) : !error && orders.length === 0 ? (
        <section className="rounded-xl border border-dashed border-outline-variant p-10 text-center">
          <h2 className="font-headline text-2xl font-bold">No orders yet</h2>
          <p className="mt-2 text-sm text-on-surface-variant">Your submitted orders will appear here.</p>
          <Link href="/products" className="mt-5 inline-flex rounded-lg bg-primary px-5 py-3 text-sm font-bold text-white">
            Browse the menu
          </Link>
        </section>
      ) : (
        <>
          {orders.length > 0 && (
            <section aria-label="Filter orders" className="mb-5 grid gap-3 rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-4 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-sm font-bold">
                Search order number
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="e.g. ORD-123"
                  className="mt-1.5 w-full rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-normal"
                />
              </label>
              <label className="text-sm font-bold">
                Order status
                <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="mt-1.5 w-full rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-normal">
                  <option value="ALL">All statuses</option>
                  <option value="PENDING_REVIEW">Pending review</option>
                  <option value="QUOTED">Quoted</option>
                  <option value="CONFIRMED">Confirmed</option>
                  <option value="IN_PREPARATION">In preparation</option>
                  <option value="READY_FOR_DELIVERY">Ready for delivery</option>
                  <option value="OUT_FOR_DELIVERY">Out for delivery</option>
                  <option value="DELIVERED">Delivered</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              </label>
              <label className="text-sm font-bold">
                Order type
                <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} className="mt-1.5 w-full rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-normal">
                  <option value="ALL">All order types</option>
                  <option value="STANDARD">Standard</option>
                  <option value="CUSTOM">Custom</option>
                </select>
              </label>
              <label className="text-sm font-bold">
                Payment status
                <select value={paymentFilter} onChange={(event) => setPaymentFilter(event.target.value)} className="mt-1.5 w-full rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-normal">
                  <option value="ALL">All payments</option>
                  <option value="PENDING">Pending</option>
                  <option value="PAID">Paid</option>
                  <option value="PARTIAL">Partial</option>
                  <option value="FAILED">Failed</option>
                  <option value="CANCELLED">Cancelled</option>
                  <option value="REFUNDED">Refunded</option>
                </select>
              </label>
            </section>
          )}
          {filteredOrders.length === 0 && orders.length > 0 ? (
            <section className="rounded-xl border border-dashed border-outline-variant p-8 text-center">
              <h2 className="font-headline text-xl font-bold">No matching orders</h2>
              <p className="mt-2 text-sm text-on-surface-variant">Try changing or clearing your filters.</p>
              <button type="button" onClick={() => { setSearch(""); setStatusFilter("ALL"); setTypeFilter("ALL"); setPaymentFilter("ALL"); }} className="mt-4 rounded-lg border border-outline-variant px-4 py-2 text-sm font-bold hover:bg-surface-container">
                Clear filters
              </button>
            </section>
          ) : (
        <ul className="space-y-4">
          {filteredOrders.map((order) => {
            const isSandboxDemo = order.orderNumber.startsWith("ORD-DEMO-");
            const canPay =
              order.canPay ??
              ((order.orderStatus === "CONFIRMED" || isSandboxDemo) && !order.hasPaid);
            const isPending =
              !isSandboxDemo &&
              !canPay &&
              (order.orderStatus === "PENDING_REVIEW" || order.orderStatus === "QUOTED");
            return (
              <li key={order.orderId} className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5 shadow-sm sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="font-mono text-sm font-bold text-primary">{order.orderNumber}</p>
                    <p className="mt-2 font-headline text-2xl font-bold">{formatLKR(order.totalAmount)}</p>
                    <p className="mt-1 text-sm text-on-surface-variant">
                      {order.itemCount} item{order.itemCount === 1 ? "" : "s"} · {order.orderType === "CUSTOM" ? "Custom order" : "Standard order"}
                      {order.orderType === "CUSTOM" && (order.paidAmount ?? 0) > 0 && !order.hasPaid
                        ? ` · Paid ${formatLKR(order.paidAmount ?? 0)} / Remaining ${formatLKR(order.remainingAmount ?? 0)}`
                        : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <span className="rounded-full bg-tertiary/15 px-3 py-1 text-xs font-bold text-tertiary">{statusLabel(order.orderStatus)}</span>
                    <span className="rounded-full bg-surface-container px-3 py-1 text-xs font-bold">Payment: {statusLabel(order.paymentStatus)}</span>
                    {order.fullPaymentNotified && !order.hasPaid && (
                      <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                        Full payment requested
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant/40 pt-4">
                  <p className="text-sm text-on-surface-variant">
                    {isSandboxDemo && canPay
                      ? "Sandbox demo order. Continue to test the PayHere checkout."
                      : isPending
                      ? "Waiting for Hasi to review and confirm this order. This page refreshes automatically."
                      : order.hasPaid
                        ? "Payment received. You can view the order and payment status."
                        : order.orderType === "CUSTOM" && order.paymentStage === "ADVANCE_PAID" && canPay
                          ? order.fullPaymentNotified
                            ? `Hasi requested the remaining 50% balance (${formatLKR(order.amountDue ?? 0)}).`
                            : `50% advance paid. Remaining balance due: ${formatLKR(order.amountDue ?? 0)}.`
                        : canPay
                          ? order.orderType === "CUSTOM"
                            ? `Quotation accepted. Pay the 50% advance (${formatLKR(order.amountDue ?? 0)}) to confirm.`
                            : "Hasi confirmed your order. You can now continue to checkout."
                          : order.orderStatus === "CANCELLED"
                            ? "This order was cancelled."
                            : "Your order is being prepared or delivered."}
                  </p>
                  {order.hasPaid ? (
                    <Link href={`/checkout/${encodeURIComponent(order.orderId)}`} className="rounded-lg border border-outline-variant px-4 py-2.5 text-sm font-bold hover:bg-surface-container">
                      View order
                    </Link>
                  ) : canPay ? (
                    <Link href={`/checkout/${encodeURIComponent(order.orderId)}`} className="rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-white hover:bg-primary/90">
                      {order.orderType === "CUSTOM"
                        ? order.paymentStage === "ADVANCE_PAID"
                          ? `Pay remaining (${formatLKR(order.amountDue ?? order.totalAmount)})`
                          : `Pay 50% advance (${formatLKR(order.amountDue ?? order.totalAmount)})`
                        : "Proceed to checkout"}
                    </Link>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
          )}
        </>
      )}
    </main>
  );
}
