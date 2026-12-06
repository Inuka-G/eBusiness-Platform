"use client";

import { useEffect, useState } from "react";
import QuotationCalculator from "@/components/admin/QuotationCalculator";
import { getAdminCustomOrders, getQuotationIngredients } from "@/lib/api/quotations";
import type { CustomOrder, IngredientOption } from "@/types/quotation";

export default function CustomOrdersManager() {
  const [orders, setOrders] = useState<CustomOrder[]>([]);
  const [ingredients, setIngredients] = useState<IngredientOption[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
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

  const selected = orders.find((order) => order.id === selectedId) ?? null;
  const update = (updated: CustomOrder) => setOrders((current) => current.map((item) => item.id === updated.id ? updated : item));

  if (loading) return <div className="p-8">Loading customized requests...</div>;
  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
      <header className="mb-7"><p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Member 5 workspace</p><h1 className="mt-1 font-headline text-3xl font-bold">Customized Orders &amp; Quotations</h1><p className="mt-2 max-w-3xl text-sm text-on-surface-variant">Turn customer ideas into accurate, profitable quotations using live inventory prices.</p></header>
      {error && <div className="mb-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</div>}
      <div className="grid items-start gap-6 xl:grid-cols-[330px_1fr]">
        <aside className="rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-3 shadow-sm">
          <div className="px-2 pb-3"><h2 className="font-bold">Requests</h2><p className="text-xs text-on-surface-variant">{orders.length} customized order{orders.length === 1 ? "" : "s"}</p></div>
          {orders.length === 0 ? <p className="rounded-lg border border-dashed border-outline-variant p-6 text-center text-sm text-on-surface-variant">No customer requests yet.</p> : <div className="space-y-2">{orders.map((order) => <button key={order.id} onClick={() => setSelectedId(order.id)} className={`w-full rounded-xl border p-3 text-left transition ${selectedId === order.id ? "border-primary bg-primary/5" : "border-transparent bg-surface-container-low hover:border-outline-variant"}`}><div className="flex items-center justify-between gap-2"><b className="text-sm">{order.customer.name}</b><span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold">{order.quotation?.status ?? order.status.replaceAll("_", " ")}</span></div><p className="mt-1 line-clamp-2 text-xs text-on-surface-variant">{order.customDescription}</p><p className="mt-2 text-[11px] font-bold text-primary">{new Date(order.requestedDate).toLocaleDateString("en-LK", { dateStyle: "medium" })}</p></button>)}</div>}
        </aside>
        <main>{selected ? <QuotationCalculator key={`${selected.id}-${selected.quotation?.updatedAt ?? "new"}`} order={selected} ingredients={ingredients} onUpdated={update} /> : <div className="rounded-2xl border border-dashed border-outline-variant p-12 text-center text-on-surface-variant">Select a request to prepare its quotation.</div>}</main>
      </div>
    </div>
  );
}
