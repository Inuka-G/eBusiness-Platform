"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import CustomOrderForm from "@/components/customer/CustomOrderForm";
import QuotationView from "@/components/customer/QuotationView";
import { useAuth } from "@/hooks/useAuth";
import { getMyCustomOrders } from "@/lib/api/quotations";
import type { CustomOrder } from "@/types/quotation";

export default function CustomOrderPage() {
  const { user, loading: authLoading } = useAuth();
  const [orders, setOrders] = useState<CustomOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadOrders = useCallback(async (silent = false) => {
    if (!user || user.role !== "CUSTOMER") return;
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const data = await getMyCustomOrders();
      setOrders(data);
      setError("");
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Could not load requests");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user || user.role !== "CUSTOMER") return;
    const initialLoad = window.setTimeout(() => void loadOrders(false), 0);
    const onFocus = () => void loadOrders(true);
    const interval = window.setInterval(() => void loadOrders(true), 20_000);
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [user, loadOrders]);

  if (authLoading) return <div className="py-20 text-center">Checking your account...</div>;
  if (!user) return <div className="mx-auto max-w-lg rounded-2xl bg-surface-container-lowest p-8 text-center shadow-sm"><h1 className="font-headline text-3xl font-bold">Sign in to request a custom order</h1><p className="mt-3 text-sm text-on-surface-variant">Your account keeps requests, quotations and decisions together.</p><Link href="/login?redirect=/custom-order" className="mt-6 inline-block rounded-xl bg-primary px-6 py-3 font-bold text-white">Sign in or register</Link></div>;
  if (user.role !== "CUSTOMER") return <div className="py-16 text-center">Use a customer account to submit customized orders.</div>;

  const update = (updated: CustomOrder) => setOrders((current) => current.map((item) => item.id === updated.id ? updated : item));
  return (
    <div>
      <section className="mb-8 rounded-3xl bg-gradient-to-br from-primary to-tertiary px-6 py-10 text-white sm:px-10">
        <p className="text-xs font-bold uppercase tracking-[0.2em] opacity-80">Made for your moment</p><h1 className="mt-2 max-w-2xl font-headline text-4xl font-bold">Custom creations, clearly priced.</h1><p className="mt-3 max-w-2xl text-sm leading-6 opacity-90">Share your idea once. Hasi calculates ingredients, work and profit accurately, then sends you one easy quotation to approve.</p>
      </section>
      <div className="grid items-start gap-8 lg:grid-cols-[1.05fr_.95fr]">
        <CustomOrderForm onCreated={(order) => setOrders((current) => [order, ...current])} />
        <section><div className="mb-4 flex items-start justify-between gap-3"><div><h2 className="font-headline text-2xl font-bold">Your requests & quotations</h2><p className="text-sm text-on-surface-variant">Track owner review, accept quotations, and complete payments.</p></div><button type="button" onClick={() => void loadOrders(true)} disabled={loading || refreshing} className="shrink-0 rounded-lg border border-outline-variant px-3 py-1.5 text-xs font-bold hover:bg-surface-container disabled:opacity-60">{refreshing ? "Refreshing..." : "Refresh"}</button></div>{error && <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}{loading ? <p>Loading...</p> : orders.length === 0 ? <div className="rounded-2xl border border-dashed border-outline-variant p-8 text-center text-sm text-on-surface-variant">No customized requests yet.</div> : <div className="space-y-4">{orders.map((order) => <QuotationView key={order.id} order={order} onUpdated={update} />)}</div>}</section>
      </div>
    </div>
  );
}
