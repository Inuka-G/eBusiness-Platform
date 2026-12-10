"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import CustomOrderForm from "@/components/customer/CustomOrderForm";
import QuotationView from "@/components/customer/QuotationView";
import { useAuth } from "@/hooks/useAuth";
import { getMyCustomOrders } from "@/lib/api/quotations";
import type { CustomOrder, CustomOrderStatus } from "@/types/quotation";

type CustomOrderTab = "request" | "history";

export default function CustomOrderPage() {
  const { user, loading: authLoading } = useAuth();
  const [orders, setOrders] = useState<CustomOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<CustomOrderTab>("request");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<CustomOrderStatus | "ALL">("ALL");

  useEffect(() => {
    let active = true;
    if (!user || user.role !== "CUSTOMER") return () => { active = false; };
    getMyCustomOrders()
      .then((data) => { if (active) { setOrders(data); setError(""); } })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load requests"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user]);

  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase();
    return orders.filter((order) =>
      (!query || order.orderNumber.toLowerCase().includes(query) || order.customDescription.toLowerCase().includes(query)) &&
      (statusFilter === "ALL" || order.status === statusFilter),
    );
  }, [orders, search, statusFilter]);

  const refreshOrders = async () => {
    setLoading(true);
    setError("");
    try {
      setOrders(await getMyCustomOrders());
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Could not load requests");
    } finally {
      setLoading(false);
    }
  };

  if (authLoading) return <div className="py-20 text-center">Checking your account...</div>;
  if (!user) return <div className="mx-auto max-w-lg rounded-2xl bg-surface-container-lowest p-8 text-center shadow-sm"><h1 className="font-headline text-3xl font-bold">Sign in to request a custom order</h1><p className="mt-3 text-sm text-on-surface-variant">Your account keeps requests, quotations and decisions together.</p><Link href="/login?redirect=/custom-order" className="mt-6 inline-block rounded-xl bg-primary px-6 py-3 font-bold text-white">Sign in or register</Link></div>;
  if (user.role !== "CUSTOMER") return <div className="py-16 text-center">Use a customer account to submit customized orders.</div>;

  const update = (updated: CustomOrder) => setOrders((current) => current.map((item) => item.id === updated.id ? updated : item));

  return (
    <div>
      <header className="mb-7 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-tertiary">Custom orders</p>
          <h1 className="mt-2 font-headline text-3xl font-bold text-on-surface sm:text-4xl">Custom creations, clearly priced.</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-on-surface-variant">Request something made for your occasion, then follow Hasi&apos;s review and quotation here.</p>
        </div>
        <button type="button" onClick={() => void refreshOrders()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-outline-variant bg-surface-container-lowest px-4 py-2.5 text-sm font-bold text-on-surface transition-colors hover:bg-surface-container disabled:opacity-60">
          <span className={`material-symbols-outlined text-lg ${loading ? "animate-spin" : ""}`} aria-hidden="true">refresh</span>
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </header>

      <section className="overflow-hidden rounded-2xl border border-outline-variant/50 bg-surface-container-lowest shadow-sm">
        <div role="tablist" aria-label="Custom order workspace" className="flex flex-wrap gap-1 border-b border-outline-variant/50 px-4 pt-3 sm:px-6">
          <button type="button" role="tab" id="custom-request-tab" aria-selected={activeTab === "request"} aria-controls="custom-request-panel" onClick={() => setActiveTab("request")} className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-bold transition-colors ${activeTab === "request" ? "border-primary text-primary" : "border-transparent text-on-surface-variant hover:text-on-surface"}`}>
            <span className="material-symbols-outlined text-lg" aria-hidden="true">edit_note</span>
            New custom request
          </button>
          <button type="button" role="tab" id="custom-history-tab" aria-selected={activeTab === "history"} aria-controls="custom-history-panel" onClick={() => setActiveTab("history")} className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-bold transition-colors ${activeTab === "history" ? "border-primary text-primary" : "border-transparent text-on-surface-variant hover:text-on-surface"}`}>
            <span className="material-symbols-outlined text-lg" aria-hidden="true">receipt_long</span>
            Request history
            <span className="rounded-full bg-surface-container px-2 py-0.5 text-xs">{orders.length}</span>
          </button>
        </div>

        {activeTab === "request" ? (
          <div role="tabpanel" id="custom-request-panel" aria-labelledby="custom-request-tab" className="p-4 sm:p-6">
            <CustomOrderForm onCreated={(order) => setOrders((current) => [order, ...current])} />
          </div>
        ) : (
          <div role="tabpanel" id="custom-history-panel" aria-labelledby="custom-history-tab" className="p-4 sm:p-6">
            <div className="mb-5 grid gap-3 md:grid-cols-[minmax(0,1fr)_240px]">
              <label className="relative block">
                <span className="sr-only">Search custom requests</span>
                <span className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xl text-on-surface-variant" aria-hidden="true">search</span>
                <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by request number or description" className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest py-3 pl-10 pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
              </label>
              <label>
                <span className="sr-only">Filter by status</span>
                <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as CustomOrderStatus | "ALL")} className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-3 text-sm text-on-surface outline-none focus:border-primary">
                  <option value="ALL">All request statuses</option>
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
            </div>
            {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            {loading ? (
              <p role="status" className="rounded-xl border border-outline-variant/50 p-8 text-center text-sm text-on-surface-variant">Loading requests…</p>
            ) : filteredOrders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-outline-variant p-10 text-center text-sm text-on-surface-variant">
                {orders.length === 0 ? "No custom requests yet. Submit one from the New custom request tab." : "No requests match those filters."}
                {(search || statusFilter !== "ALL") && <button type="button" onClick={() => { setSearch(""); setStatusFilter("ALL"); }} className="mt-3 block w-full font-bold text-primary hover:underline">Clear filters</button>}
              </div>
            ) : (
              <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3">{filteredOrders.map((order) => <QuotationView key={order.id} order={order} onUpdated={update} />)}</div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
