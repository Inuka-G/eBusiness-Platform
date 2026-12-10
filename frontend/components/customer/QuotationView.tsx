"use client";

import Link from "next/link";
import { useState } from "react";
import { formatLKR } from "@/lib/utils/currency";
import { respondToQuotation } from "@/lib/api/quotations";
import type { CustomOrder } from "@/types/quotation";

export default function QuotationView({ order, onUpdated }: { order: CustomOrder; onUpdated: (order: CustomOrder) => void }) {
  const [revision, setRevision] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const quotation = order.quotation;
  const paymentSummary = order.paymentSummary;
  const paymentStage = paymentSummary?.paymentStage ?? "UNPAID";

  const displayStatus = (() => {
    if (quotation?.status === "DRAFT" && quotation.notes?.includes("Customer revision request:")) {
      return "REVISION REQUESTED";
    }
    if (quotation?.status === "ACCEPTED") {
      if (paymentStage === "FULLY_PAID") return "FULLY PAID";
      if (paymentStage === "ADVANCE_PAID") return "50% ADVANCE PAID";
    }
    return quotation?.status.replaceAll("_", " ") ?? order.status.replaceAll("_", " ");
  })();

  const respond = async (action: "ACCEPT" | "REJECT" | "REVISION") => {
    if (!quotation) return;
    setBusy(true); setError(""); setNotice("");
    try {
      onUpdated(await respondToQuotation(quotation.id, action, revision));
      setRevision("");
      setNotice(action === "ACCEPT" ? "Quotation accepted successfully. Please proceed to checkout to pay the 50% advance." : action === "REJECT" ? "Quotation rejected successfully. The owner has been notified." : "Revision request sent successfully. The owner can now update your quotation.");
    }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not update quotation"); }
    finally { setBusy(false); }
  };

  const advanceAmount = paymentSummary?.advanceAmount ?? quotation?.advancePayment ?? 0;
  const paidAmount = paymentSummary?.paidAmount ?? 0;
  const remainingAmount = paymentSummary?.remainingAmount ?? Math.max(0, (quotation?.totalQuotedPrice ?? 0) - paidAmount);

  return (
    <article className="rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-xs font-bold uppercase tracking-wider text-primary">{order.orderNumber}</p><h3 className="mt-1 font-headline text-xl font-bold">{order.customDescription}</h3><p className="mt-1 text-sm text-on-surface-variant">Required {new Date(order.requestedDate).toLocaleDateString("en-LK", { dateStyle: "medium" })} · Qty {order.servingSize}</p></div>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${displayStatus === "ACCEPTED" || displayStatus === "FULLY PAID" ? "bg-emerald-100 text-emerald-800" : displayStatus === "50% ADVANCE PAID" ? "bg-teal-100 text-teal-800" : displayStatus === "SENT" ? "bg-blue-100 text-blue-800" : displayStatus === "REJECTED" ? "bg-red-100 text-red-800" : displayStatus === "REVISION REQUESTED" ? "bg-purple-100 text-purple-800" : "bg-amber-100 text-amber-800"}`}>{displayStatus}</span>
      </div>
      {order.referenceImageUrl && (
        <div className="mt-4 overflow-hidden rounded-xl border border-outline-variant/60 bg-surface-container-low">
          {/* Customer-supplied URLs cannot be restricted to Next.js configured image hosts. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={order.referenceImageUrl} alt="Reference selected for this customized order" referrerPolicy="no-referrer" className="h-48 w-full object-cover sm:h-56" />
          <p className="px-3 py-2 text-xs font-bold text-on-surface-variant">Your selected inspiration</p>
        </div>
      )}
      {notice && <div role="status" aria-live="polite" className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"><span>{notice}</span><button type="button" onClick={() => setNotice("")} aria-label="Dismiss confirmation" className="font-bold">×</button></div>}
      {error && <div role="alert" className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"><span>{error}</span><button type="button" onClick={() => setError("")} aria-label="Dismiss error" className="font-bold">×</button></div>}
      {!quotation && <p className="mt-5 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">The owner is reviewing ingredients and costs. Your quotation will appear here.</p>}
      {quotation && (
        <div className="mt-5">
          <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div className="rounded-lg bg-surface-container-low p-3"><span className="block text-xs text-on-surface-variant">Ingredients</span><b>{formatLKR(quotation.ingredientsCost)}</b></div>
            <div className="rounded-lg bg-surface-container-low p-3"><span className="block text-xs text-on-surface-variant">Labour + expenses</span><b>{formatLKR(quotation.labourCost + quotation.additionalExpenses)}</b></div>
            <div className="rounded-lg bg-surface-container-low p-3"><span className="block text-xs text-on-surface-variant">Profit margin</span><b>{formatLKR(quotation.profitMarginAmount)}</b></div>
            <div className="rounded-lg bg-surface-container-low p-3"><span className="block text-xs text-on-surface-variant">Delivery</span><b>{formatLKR(quotation.deliveryFee)}</b></div>
          </div>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-3 rounded-xl bg-primary p-4 text-white">
            <div><span className="text-xs opacity-80">Total quoted price</span><p className="text-2xl font-bold">{formatLKR(quotation.totalQuotedPrice)}</p></div>
            <div className="text-right"><span className="text-xs opacity-80">50% advance after acceptance</span><p className="text-xl font-bold">{formatLKR(quotation.advancePayment)}</p></div>
          </div>
          {quotation.notes && <p className="mt-3 whitespace-pre-line text-sm text-on-surface-variant"><b>Owner notes:</b> {quotation.notes}</p>}
          {quotation.status === "SENT" && (
            <div className="mt-5 border-t border-outline-variant/50 pt-4">
              <textarea value={revision} onChange={(e) => setRevision(e.target.value)} rows={2} className="w-full rounded-lg border border-outline-variant bg-white px-3 py-2 text-sm outline-none focus:border-primary" placeholder="Describe changes here if you want a revision" />
              <div className="mt-3 flex flex-wrap gap-2">
                <button disabled={busy} onClick={() => void respond("ACCEPT")} className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white">Accept quotation</button>
                <button disabled={busy || revision.trim().length < 5} onClick={() => void respond("REVISION")} className="rounded-lg border border-primary px-4 py-2 text-sm font-bold text-primary">Request revision</button>
                <button disabled={busy} onClick={() => void respond("REJECT")} className="rounded-lg px-4 py-2 text-sm font-bold text-red-700">Reject</button>
              </div>
            </div>
          )}
          {quotation.status === "ACCEPTED" && (
            <div className="mt-4 space-y-3 border-t border-outline-variant/50 pt-4">
              {paymentStage === "UNPAID" && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <p className="text-sm font-bold text-emerald-900">Quotation accepted — 50% advance required</p>
                  <p className="mt-1 text-xs text-emerald-800">
                    Pay the 50% advance ({formatLKR(advanceAmount)}) via PayHere to confirm your order and reserve ingredients.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <Link
                      href={`/checkout/${encodeURIComponent(order.id)}`}
                      className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:opacity-90"
                    >
                      <span className="material-symbols-outlined text-lg">payments</span>
                      Checkout &amp; Pay 50% Advance ({formatLKR(advanceAmount)})
                    </Link>
                  </div>
                </div>
              )}

              {paymentStage === "ADVANCE_PAID" && (
                <div className="space-y-3">
                  {paymentSummary?.fullPaymentNotified && (
                    <div
                      role="status"
                      className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950"
                    >
                      <p className="text-sm font-bold">
                        Full payment requested by Hasi
                      </p>
                      <p className="mt-1 text-xs">
                        Please complete the remaining 50% balance ({formatLKR(remainingAmount)}) so your custom order can be scheduled for delivery.
                        {paymentSummary.fullPaymentNotifiedAt && (
                          <> Notified {new Date(paymentSummary.fullPaymentNotifiedAt).toLocaleString("en-LK", { dateStyle: "medium", timeStyle: "short" })}.</>
                        )}
                      </p>
                    </div>
                  )}

                  <div className="rounded-xl border border-teal-200 bg-teal-50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-teal-900">50% Advance Paid — Order Confirmed</p>
                      <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-bold text-teal-800">
                        Paid {formatLKR(paidAmount)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-teal-800">
                      Order status: <b>{order.status.replaceAll("_", " ")}</b> · Remaining balance due: <b>{formatLKR(remainingAmount)}</b>
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <Link
                        href={`/checkout/${encodeURIComponent(order.id)}`}
                        className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:opacity-90"
                      >
                        <span className="material-symbols-outlined text-lg">payments</span>
                        Checkout &amp; Pay Remaining Balance ({formatLKR(remainingAmount)})
                      </Link>
                    </div>
                  </div>
                </div>
              )}

              {paymentStage === "FULLY_PAID" && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold text-emerald-900">Full Payment Completed (100% Paid)</p>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                      Paid {formatLKR(paidAmount)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-emerald-800">
                    Order status: <b>{order.status.replaceAll("_", " ")}</b> · Your order is ready for delivery coordination.
                  </p>
                  <div className="mt-3">
                    <Link
                      href={`/checkout/${encodeURIComponent(order.id)}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-4 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100/50"
                    >
                      <span className="material-symbols-outlined text-base">receipt_long</span>
                      View payment receipt
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
