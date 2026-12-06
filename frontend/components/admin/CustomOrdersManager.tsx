"use client";

import { useEffect, useMemo, useState } from "react";
import QuotationCalculator from "@/components/admin/QuotationCalculator";
import { getAdminCustomOrders, getQuotationIngredients } from "@/lib/api/quotations";
import type { CustomOrder, IngredientOption } from "@/types/quotation";

type Filter = "ALL" | "PENDING" | "DRAFT" | "SENT" | "ACCEPTED" | "REJECTED";

const statusText = (order: CustomOrder) => {
  if (order.quotation?.status === "DRAFT" && order.quotation.notes?.includes("Customer revision request:")) {
    return "REVISION REQUESTED";
  }
  return order.quotation?.status ?? order.status.replaceAll("_", " ");
};

const statusStyle = (status: string) => {
  if (status === "ACCEPTED") return "bg-emerald-100 text-emerald-800";
  if (status === "REJECTED" || status === "CANCELLED") return "bg-red-100 text-red-800";
  if (status === "SENT") return "bg-blue-100 text-blue-800";
  if (status === "REVISION REQUESTED") return "bg-purple-100 text-purple-800";
  if (status === "DRAFT") return "bg-slate-100 text-slate-700";
  return "bg-amber-100 text-amber-800";
};

export default function CustomOrdersManager() {
  const [orders, setOrders] = useState<CustomOrder[]>([]);
  const [ingredients, setIngredients] = useState<IngredientOption[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([getAdminCustomOrders(), getQuotationIngredients()])
      .then(([requestData, ingredientData]) => {
        if (!active) return;
        setOrders(requestData);
        setIngredients(ingredientData);
        setSelectedId(requestData[0]?.id ?? null);
        setError("");
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load customized orders");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const filteredOrders = useMemo(() => {
    const term = search.trim().toLowerCase();
    return orders.filter((order) => {
      const status = statusText(order);
      const matchesFilter = filter === "ALL" ||
        (filter === "PENDING" && status === "PENDING REVIEW") || status === filter;
      const matchesSearch = !term || [order.orderNumber, order.customer.name, order.customDescription]
        .some((value) => value.toLowerCase().includes(term));
      return matchesFilter && matchesSearch;
    });
  }, [orders, search, filter]);

  const selected = orders.find((order) => order.id === selectedId) ?? null;
  const update = (updated: CustomOrder) => setOrders((current) =>
    current.map((item) => item.id === updated.id ? updated : item));

  if (loading) return <div className="p-8">Loading customized requests...</div>;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
      <header className="mb-7">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Member 5 workspace</p>
        <h1 className="mt-1 font-headline text-3xl font-bold">Customized Orders &amp; Quotations</h1>
        <p className="mt-2 max-w-3xl text-sm text-on-surface-variant">Turn customer ideas into accurate, profitable quotations using live inventory prices.</p>
      </header>

      <div className="mb-6 grid gap-2 rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-4 text-center text-xs font-bold sm:grid-cols-6">
        {["1. Request", "2. Costing", "3. Draft", "4. Sent", "5. Decision", "6. Advance"].map((step) =>
          <div key={step} className="rounded-lg bg-surface-container-low px-2 py-2">{step}</div>)}
      </div>

      {error && <div className="mb-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</div>}
      <div className="grid items-start gap-6 xl:grid-cols-[350px_1fr]">
        <aside className="rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-3 shadow-sm">
          <div className="px-2 pb-3"><h2 className="font-bold">Requests</h2><p className="text-xs text-on-surface-variant">{orders.length} customized order{orders.length === 1 ? "" : "s"}</p></div>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search customer or order..." className="mb-2 w-full rounded-lg border border-outline-variant bg-white px-3 py-2 text-sm outline-none focus:border-primary" />
          <select value={filter} onChange={(event) => setFilter(event.target.value as Filter)} className="mb-3 w-full rounded-lg border border-outline-variant bg-white px-3 py-2 text-sm outline-none focus:border-primary">
            <option value="ALL">All statuses</option><option value="PENDING">Pending review</option><option value="DRAFT">Draft</option><option value="SENT">Sent</option><option value="ACCEPTED">Accepted</option><option value="REJECTED">Rejected</option>
          </select>
          {filteredOrders.length === 0 ? <p className="rounded-lg border border-dashed border-outline-variant p-6 text-center text-sm text-on-surface-variant">{orders.length ? "No requests match this search or filter." : "No customer requests yet."}</p> :
            <div className="space-y-2">{filteredOrders.map((order) => { const status = statusText(order); return <button key={order.id} onClick={() => setSelectedId(order.id)} className={`w-full rounded-xl border p-3 text-left transition ${selectedId === order.id ? "border-primary bg-primary/5" : "border-transparent bg-surface-container-low hover:border-outline-variant"}`}><div className="flex items-center justify-between gap-2"><b className="text-sm">{order.customer.name}</b><span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${statusStyle(status)}`}>{status}</span></div><p className="mt-1 line-clamp-2 text-xs text-on-surface-variant">{order.customDescription}</p><p className="mt-2 text-[11px] font-bold text-primary">{new Date(order.requestedDate).toLocaleDateString("en-LK", { dateStyle: "medium" })}</p></button>; })}</div>}
        </aside>
        <main>{selected ? <QuotationCalculator key={`${selected.id}-${selected.quotation?.updatedAt ?? "new"}`} order={selected} ingredients={ingredients} onUpdated={update} /> : <div className="rounded-2xl border border-dashed border-outline-variant p-12 text-center text-on-surface-variant">Select a request to prepare its quotation.</div>}</main>
      </div>
    </div>
  );
}
