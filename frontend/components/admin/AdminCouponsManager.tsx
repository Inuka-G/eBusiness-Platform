"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  createCoupon,
  deleteCoupon,
  getAdminCoupons,
  updateCoupon,
} from "@/lib/api/coupons";
import { formatLKR } from "@/lib/utils/currency";
import type { Coupon, CouponPayload } from "@/types/coupon";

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

const createBlankForm = (): CouponPayload => {
  const start = new Date();
  const end = new Date();
  end.setDate(end.getDate() + 30);
  return {
    code: "",
    title: "",
    description: null,
    discountPercentage: 10,
    minOrderAmount: null,
    startDate: localDateInput(start),
    endDate: localDateInput(end),
    isActive: true,
  };
};

const toPayload = (coupon: Coupon, isActive = coupon.isActive): CouponPayload => ({
  code: coupon.code,
  title: coupon.title,
  description: coupon.description,
  discountPercentage: coupon.discountPercentage,
  minOrderAmount: coupon.minOrderAmount,
  startDate: localDateInput(new Date(coupon.startDate)),
  endDate: localDateInput(new Date(coupon.endDate)),
  isActive,
});

const dateFormatter = new Intl.DateTimeFormat("en-LK", {
  dateStyle: "medium",
  timeZone: "Asia/Colombo",
});

function couponState(coupon: Coupon): { label: string; className: string } {
  const now = Date.now();
  if (!coupon.isActive) {
    return { label: "Paused", className: "bg-surface-container text-on-surface-variant" };
  }
  if (Date.parse(coupon.startDate) > now) {
    return { label: "Scheduled", className: "bg-blue-100 text-blue-800" };
  }
  if (Date.parse(coupon.endDate) < now) {
    return { label: "Expired", className: "bg-surface-container text-on-surface-variant" };
  }
  return { label: "Live", className: "bg-green-100 text-green-800" };
}

export default function AdminCouponsManager() {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [form, setForm] = useState<CouponPayload>(createBlankForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadCoupons = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setCoupons(await getAdminCoupons());
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : "Could not load coupons.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadCoupons(), 0);
    return () => window.clearTimeout(timer);
  }, [loadCoupons]);

  const filteredCoupons = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return coupons;
    return coupons.filter(
      (coupon) =>
        coupon.code.toLowerCase().includes(query) ||
        coupon.title.toLowerCase().includes(query),
    );
  }, [coupons, search]);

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
      const payload: CouponPayload = {
        ...form,
        code: form.code.trim().toUpperCase(),
        title: form.title.trim(),
        description: form.description?.trim() || null,
        minOrderAmount:
          form.minOrderAmount === null || Number.isNaN(form.minOrderAmount)
            ? null
            : form.minOrderAmount,
      };
      if (editingId) await updateCoupon(editingId, payload);
      else await createCoupon(payload);
      resetForm();
      setNotice(editingId ? "Coupon updated." : "Coupon created.");
      await loadCoupons();
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : "Could not save this coupon.",
      );
    } finally {
      setSaving(false);
    }
  };

  const beginEdit = (coupon: Coupon) => {
    setEditingId(coupon.id);
    setForm(toPayload(coupon));
    setConfirmDeleteId(null);
    setError(null);
    setNotice(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const toggleActive = async (coupon: Coupon) => {
    setBusyId(coupon.id);
    setError(null);
    setNotice(null);
    try {
      await updateCoupon(coupon.id, toPayload(coupon, !coupon.isActive));
      setNotice(coupon.isActive ? "Coupon paused." : "Coupon activated.");
      await loadCoupons();
    } catch (toggleError) {
      setError(
        toggleError instanceof Error
          ? toggleError.message
          : "Could not update coupon status.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      await deleteCoupon(id);
      if (editingId === id) {
        setForm(createBlankForm());
        setEditingId(null);
      }
      setConfirmDeleteId(null);
      setNotice("Coupon deleted.");
      await loadCoupons();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Could not delete this coupon.",
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <main className="mx-auto max-w-6xl space-y-7 p-4 text-on-surface sm:p-6 lg:p-8">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-tertiary">
          Marketing
        </p>
        <h1 className="mt-2 font-headline text-3xl font-bold sm:text-4xl">
          Coupon management
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-on-surface-variant">
          Create and manage percentage discount coupons. Customers can apply active
          coupon codes at checkout to receive a percentage off their order subtotal.
        </p>
      </header>

      {(error || notice) && (
        <p
          role={error ? "alert" : "status"}
          className={`rounded-lg px-4 py-3 text-sm ${
            error
              ? "bg-error-container/50 text-error"
              : "bg-secondary-container text-on-secondary-container"
          }`}
        >
          {error || notice}
        </p>
      )}

      <section className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5 shadow-sm sm:p-6">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-headline text-2xl font-bold">
              {editingId ? "Edit coupon" : "Create a percentage coupon"}
            </h2>
            <p className="mt-1 text-sm text-on-surface-variant">
              Set a unique coupon code, percentage discount, and validity dates.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg border border-outline-variant px-3 py-2 text-sm font-bold hover:bg-surface-container"
            >
              Cancel edit
            </button>
          )}
        </div>

        <form onSubmit={(event) => void submit(event)} className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-bold">
            Coupon code
            <input
              required
              minLength={2}
              maxLength={32}
              value={form.code}
              onChange={(event) =>
                setForm({
                  ...form,
                  code: event.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""),
                })
              }
              placeholder="SAVE10"
              className="mt-1.5 w-full rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-admin-mono font-normal uppercase"
            />
            <span className="mt-1 block text-xs font-normal text-on-surface-variant">
              Letters, numbers, hyphens, or underscores (2–32 chars).
            </span>
          </label>

          <label className="text-sm font-bold">
            Discount percentage (%)
            <input
              required
              type="number"
              min="0.01"
              max="100"
              step="0.01"
              value={form.discountPercentage}
              onChange={(event) =>
                setForm({ ...form, discountPercentage: Number(event.target.value) })
              }
              placeholder="10"
              className="mt-1.5 w-full rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-normal"
            />
            <span className="mt-1 block text-xs font-normal text-on-surface-variant">
              Applied to the order subtotal at checkout (1% – 100%).
            </span>
          </label>

          <label className="text-sm font-bold">
            Coupon title
            <input
              required
              maxLength={100}
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              placeholder="Weekend 10% Off"
              className="mt-1.5 w-full rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-normal"
            />
          </label>

          <label className="text-sm font-bold">
            Minimum order (LKR){" "}
            <span className="font-normal text-on-surface-variant">(optional)</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.minOrderAmount ?? ""}
              onChange={(event) =>
                setForm({
                  ...form,
                  minOrderAmount:
                    event.target.value === "" ? null : Number(event.target.value),
                })
              }
              placeholder="e.g. 2000"
              className="mt-1.5 w-full rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-normal"
            />
          </label>

          <label className="text-sm font-bold sm:col-span-2">
            Description{" "}
            <span className="font-normal text-on-surface-variant">(optional)</span>
            <textarea
              maxLength={500}
              rows={2}
              value={form.description ?? ""}
              onChange={(event) =>
                setForm({ ...form, description: event.target.value || null })
              }
              placeholder="Internal notes or terms for this coupon."
              className="mt-1.5 w-full rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-normal"
            />
          </label>

          <label className="text-sm font-bold">
            Valid from
            <input
              required
              type="date"
              value={form.startDate}
              onChange={(event) => setForm({ ...form, startDate: event.target.value })}
              className="mt-1.5 w-full rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-normal"
            />
          </label>

          <label className="text-sm font-bold">
            Valid until
            <input
              required
              type="date"
              min={form.startDate}
              value={form.endDate}
              onChange={(event) => setForm({ ...form, endDate: event.target.value })}
              className="mt-1.5 w-full rounded-lg border border-outline-variant bg-white px-3 py-2.5 font-normal"
            />
          </label>

          <label className="flex items-center gap-2 self-end rounded-lg border border-outline-variant px-3 py-3 text-sm font-bold sm:col-span-2">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(event) => setForm({ ...form, isActive: event.target.checked })}
              className="h-4 w-4 accent-primary"
            />
            Active (customers can apply this coupon at checkout during its valid dates)
          </label>

          <div className="flex flex-wrap gap-3 sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-primary px-5 py-3 text-sm font-bold text-white hover:bg-primary/90 disabled:opacity-60"
            >
              {saving ? "Saving…" : editingId ? "Save changes" : "Create coupon"}
            </button>
          </div>
        </form>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-headline text-2xl font-bold">All coupons</h2>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search code or title…"
              aria-label="Search coupons"
              className="rounded-lg border border-outline-variant bg-white px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={() => void loadCoupons()}
              disabled={loading}
              className="rounded-lg border border-outline-variant px-3 py-2 text-sm font-bold hover:bg-surface-container disabled:opacity-60"
            >
              Refresh
            </button>
          </div>
        </div>

        {loading ? (
          <p
            role="status"
            className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-8 text-center text-sm text-on-surface-variant"
          >
            Loading coupons…
          </p>
        ) : filteredCoupons.length === 0 ? (
          <p className="rounded-xl border border-dashed border-outline-variant p-8 text-center text-sm text-on-surface-variant">
            {coupons.length === 0
              ? "No coupons yet. Create your first percentage coupon above."
              : "No coupons match your search."}
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredCoupons.map((coupon) => {
              const state = couponState(coupon);
              const isBusy = busyId === coupon.id;
              return (
                <article
                  key={coupon.id}
                  className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md border border-dashed border-primary/40 bg-primary/5 px-2.5 py-1 font-admin-mono text-sm font-bold tracking-wider text-primary">
                          {coupon.code}
                        </span>
                        <span className="rounded-full bg-secondary-container px-2.5 py-1 text-xs font-bold text-secondary">
                          {coupon.discountPercentage}% OFF
                        </span>
                      </div>
                      <h3 className="mt-2 font-headline text-xl font-bold">
                        {coupon.title}
                      </h3>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold ${state.className}`}
                    >
                      {state.label}
                    </span>
                  </div>

                  {coupon.description && (
                    <p className="mt-2 whitespace-pre-wrap text-sm text-on-surface-variant">
                      {coupon.description}
                    </p>
                  )}

                  <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-on-surface-variant">
                    <span>
                      {dateFormatter.format(new Date(coupon.startDate))} –{" "}
                      {dateFormatter.format(new Date(coupon.endDate))}
                    </span>
                    {coupon.minOrderAmount !== null && (
                      <span>Min. {formatLKR(coupon.minOrderAmount)}</span>
                    )}
                    <span>
                      {coupon.usageCount} {coupon.usageCount === 1 ? "use" : "uses"}
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-outline-variant/40 pt-4">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => beginEdit(coupon)}
                      className="rounded-lg border border-outline-variant px-4 py-2 text-sm font-bold hover:bg-surface-container disabled:opacity-50"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void toggleActive(coupon)}
                      className="rounded-lg border border-outline-variant px-4 py-2 text-sm font-bold hover:bg-surface-container disabled:opacity-50"
                    >
                      {coupon.isActive ? "Pause" : "Activate"}
                    </button>
                    {confirmDeleteId === coupon.id ? (
                      <div className="ml-auto flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDelete(coupon.id)}
                          className="rounded-lg bg-error px-3 py-2 text-xs font-bold text-white hover:bg-error/90 disabled:opacity-50"
                        >
                          {isBusy ? "Deleting…" : "Confirm delete"}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-outline-variant px-3 py-2 text-xs font-bold hover:bg-surface-container"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(coupon.id)}
                        className="ml-auto rounded-lg border border-error/30 px-3 py-2 text-sm font-bold text-error hover:bg-error-container/40 disabled:opacity-50"
                      >
                        Delete
                      </button>
                    )}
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
