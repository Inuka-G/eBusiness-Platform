"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { createPromotion, getAdminPromotions, updatePromotion } from "@/lib/api/promotions";
import { formatLKR } from "@/lib/utils/currency";
import type { Promotion, PromotionPayload } from "@/types/promotion";

const localDateInput = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
};

const createBlankForm = (): PromotionPayload => {
  const start = new Date();
  const end = new Date();
  end.setDate(end.getDate() + 7);
  return {
    title: "",
    offerType: "DISCOUNT",
    code: null,
    description: null,
    discountType: "PERCENTAGE",
    discountValue: 10,
    minOrderAmount: null,
    startDate: localDateInput(start),
    endDate: localDateInput(end),
    isActive: true,
  };
};

const toPayload = (promotion: Promotion, isActive = promotion.isActive): PromotionPayload => ({
  title: promotion.title,
  offerType: promotion.offerType,
  code: promotion.code,
  description: promotion.description,
  discountType: promotion.discountType,
  discountValue: promotion.discountValue,
  minOrderAmount: promotion.minOrderAmount,
  startDate: localDateInput(new Date(promotion.startDate)),
  endDate: localDateInput(new Date(promotion.endDate)),
  isActive,
});

const dateFormatter = new Intl.DateTimeFormat("en-LK", {
  dateStyle: "medium",
  timeZone: "Asia/Colombo",
});

function promotionState(promotion: Promotion): { label: string; className: string } {
  const now = Date.now();
  if (!promotion.isActive) return { label: "Paused", className: "bg-surface-container text-on-surface-variant" };
  if (Date.parse(promotion.startDate) > now) return { label: "Scheduled", className: "bg-blue-100 text-blue-800" };
  if (Date.parse(promotion.endDate) < now) return { label: "Expired", className: "bg-surface-container text-on-surface-variant" };
  return { label: "Live", className: "bg-green-100 text-green-800" };
}

export default function AdminPromotionsManager() {
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [form, setForm] = useState<PromotionPayload>(createBlankForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadPromotions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setPromotions(await getAdminPromotions());
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load promotions.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadPromotions(), 0);
    return () => window.clearTimeout(timer);
  }, [loadPromotions]);

  const resetForm = () => {
    setForm(createBlankForm());
    setEditingId(null);
    setError(null);
    setNotice(null);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const payload: PromotionPayload = {
        ...form,
        code: form.code?.trim().toUpperCase() || null,
        description: form.description?.trim() || null,
        minOrderAmount: form.minOrderAmount === null || Number.isNaN(form.minOrderAmount)
          ? null
          : form.minOrderAmount,
      };
      if (editingId) await updatePromotion(editingId, payload);
      else await createPromotion(payload);
      resetForm();
      setNotice(editingId ? "Promotion updated." : "Promotion created.");
      await loadPromotions();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save this promotion.");
    } finally {
      setSaving(false);
    }
  };

  const beginEdit = (promotion: Promotion) => {
    setEditingId(promotion.id);
    setForm(toPayload(promotion));
    setError(null);
    setNotice(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const toggleActive = async (promotion: Promotion) => {
    setError(null);
    setNotice(null);
    try {
      await updatePromotion(promotion.id, toPayload(promotion, !promotion.isActive));
      setNotice(promotion.isActive ? "Promotion paused." : "Promotion activated.");
      await loadPromotions();
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : "Could not update promotion status.");
    }
  };

  return (
    <main className="mx-auto max-w-6xl space-y-7 p-4 text-on-surface sm:p-6 lg:p-8">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-tertiary">Marketing</p>
        <h1 className="mt-2 font-headline text-3xl font-bold sm:text-4xl">Promotions &amp; offers</h1>
        <p className="mt-2 max-w-2xl text-sm text-on-surface-variant">
          Create a time-limited offer. Active offers appear on the customer homepage.
        </p>
      </header>

      {(error || notice) && (
        <p role={error ? "alert" : "status"} className={`rounded-lg px-4 py-3 text-sm ${error ? "bg-error-container/50 text-error" : "bg-secondary-container text-on-secondary-container"}`}>
          {error || notice}
        </p>
      )}

      <section className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5 shadow-sm sm:p-6">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-headline text-2xl font-bold">{editingId ? "Edit promotion" : "Create a promotion"}</h2>
            <p className="mt-1 text-sm text-on-surface-variant">Set the offer details and the dates it should appear.</p>
          </div>
          {editingId && <button type="button" onClick={resetForm} className="rounded-lg border border-outline-variant px-3 py-2 text-sm font-bold hover:bg-surface-container">Cancel edit</button>}
        </div>
        <form onSubmit={(event) => void submit(event)} className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-bold sm:col-span-2">Offer title
            <input required maxLength={100} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="Weekend family treat" className="mt-1.5 w-full rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-normal" />
          </label>
          <label className="text-sm font-bold sm:col-span-2">Description
            <textarea maxLength={500} rows={3} value={form.description ?? ""} onChange={(event) => setForm({ ...form, description: event.target.value || null })} placeholder="Tell customers what is included in this offer." className="mt-1.5 w-full rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-normal" />
          </label>
          <label className="text-sm font-bold">Offer type
            <select value={form.offerType} onChange={(event) => setForm({ ...form, offerType: event.target.value as PromotionPayload["offerType"] })} className="mt-1.5 w-full rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-normal">
              <option value="DISCOUNT">Percentage or amount off</option>
              <option value="BUY_ONE_GET_ONE">Buy 1, Get 1</option>
              <option value="FREE_DELIVERY">Free delivery</option>
              <option value="CUSTOM">Other special offer</option>
            </select>
          </label>
          {form.offerType === "DISCOUNT" ? (
            <>
              <label className="text-sm font-bold">Discount type
                <select value={form.discountType} onChange={(event) => setForm({ ...form, discountType: event.target.value as PromotionPayload["discountType"] })} className="mt-1.5 w-full rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-normal">
                  <option value="PERCENTAGE">Percentage</option>
                  <option value="FIXED">Fixed amount (LKR)</option>
                </select>
              </label>
              <label className="text-sm font-bold">Discount value
                <input required type="number" min="0.01" max={form.discountType === "PERCENTAGE" ? 100 : undefined} step="0.01" value={form.discountValue} onChange={(event) => setForm({ ...form, discountValue: Number(event.target.value) })} className="mt-1.5 w-full rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-normal" />
              </label>
            </>
          ) : (
            <p className="flex items-center rounded-lg bg-surface-container-low px-4 py-3 text-sm text-on-surface-variant">
              Describe the offer terms in the description. For example, specify which items are included in the Buy 1, Get 1 offer.
            </p>
          )}
          <label className="text-sm font-bold">Offer code <span className="font-normal text-on-surface-variant">(optional)</span>
            <input maxLength={32} value={form.code ?? ""} onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() || null })} placeholder="WEEKEND10" className="mt-1.5 w-full rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-normal uppercase" />
          </label>
          <label className="text-sm font-bold">Minimum order (LKR) <span className="font-normal text-on-surface-variant">(optional)</span>
            <input type="number" min="0" step="0.01" value={form.minOrderAmount ?? ""} onChange={(event) => setForm({ ...form, minOrderAmount: event.target.value === "" ? null : Number(event.target.value) })} className="mt-1.5 w-full rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-normal" />
          </label>
          <label className="text-sm font-bold">Starts on
            <input required type="date" value={form.startDate} onChange={(event) => setForm({ ...form, startDate: event.target.value })} className="mt-1.5 w-full rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-normal" />
          </label>
          <label className="text-sm font-bold">Ends on
            <input required type="date" min={form.startDate} value={form.endDate} onChange={(event) => setForm({ ...form, endDate: event.target.value })} className="mt-1.5 w-full rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-normal" />
          </label>
          <label className="flex items-center gap-2 self-end rounded-lg border border-outline-variant px-3 py-3 text-sm font-bold sm:col-span-2">
            <input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} className="h-4 w-4 accent-primary" />
            Active (show this offer on the homepage during its dates)
          </label>
          <div className="flex flex-wrap gap-3 sm:col-span-2">
            <button type="submit" disabled={saving} className="rounded-lg bg-primary px-5 py-3 text-sm font-bold text-white hover:bg-primary/90 disabled:opacity-60">
              {saving ? "Saving…" : editingId ? "Save changes" : "Publish promotion"}
            </button>
          </div>
        </form>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-headline text-2xl font-bold">All promotions</h2>
          <button type="button" onClick={() => void loadPromotions()} disabled={loading} className="rounded-lg border border-outline-variant px-3 py-2 text-sm font-bold hover:bg-surface-container disabled:opacity-60">Refresh</button>
        </div>
        {loading ? (
          <p role="status" className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-8 text-center text-sm text-on-surface-variant">Loading promotions…</p>
        ) : promotions.length === 0 ? (
          <p className="rounded-xl border border-dashed border-outline-variant p-8 text-center text-sm text-on-surface-variant">No promotions yet. Create your first offer above.</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {promotions.map((promotion) => {
              const state = promotionState(promotion);
              const offerLabel = promotion.offerType === "BUY_ONE_GET_ONE"
                ? "Buy 1, Get 1"
                : promotion.offerType === "FREE_DELIVERY"
                  ? "Free delivery"
                  : promotion.offerType === "CUSTOM"
                    ? "Special offer"
                    : promotion.discountType === "PERCENTAGE"
                      ? `${promotion.discountValue}% off`
                      : `${formatLKR(promotion.discountValue)} off`;
              return (
                <article key={promotion.id} className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-primary">{offerLabel}</p>
                      <h3 className="mt-1 font-headline text-xl font-bold">{promotion.title}</h3>
                    </div>
                    <span className={`rounded-full px-3 py-1 text-xs font-bold ${state.className}`}>{state.label}</span>
                  </div>
                  {promotion.description && <p className="mt-3 whitespace-pre-wrap text-sm text-on-surface-variant">{promotion.description}</p>}
                  <p className="mt-4 text-xs text-on-surface-variant">
                    {dateFormatter.format(new Date(promotion.startDate))} – {dateFormatter.format(new Date(promotion.endDate))}
                    {promotion.code && <span> · Code: <strong className="text-on-surface">{promotion.code}</strong></span>}
                    {promotion.minOrderAmount !== null && <span> · Min. {formatLKR(promotion.minOrderAmount)}</span>}
                  </p>
                  <div className="mt-4 flex gap-2 border-t border-outline-variant/40 pt-4">
                    <button type="button" onClick={() => beginEdit(promotion)} className="rounded-lg border border-outline-variant px-4 py-2 text-sm font-bold hover:bg-surface-container">Edit</button>
                    <button type="button" onClick={() => void toggleActive(promotion)} className="rounded-lg border border-outline-variant px-4 py-2 text-sm font-bold hover:bg-surface-container">
                      {promotion.isActive ? "Pause" : "Activate"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
