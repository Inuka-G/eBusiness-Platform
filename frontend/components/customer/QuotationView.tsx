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
    <article className="flex h-full flex-col rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-5 shadow-sm">
      {/* Section 1: Header */}
      <div className="flex min-h-[60px] flex-wrap items-start justify-between gap-2 border-b border-outline-variant/40 pb-3">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wider text-primary">{order.orderNumber}</p>
          <p className="mt-1 text-xs text-on-surface-variant">
            Required {new Date(order.requestedDate).toLocaleDateString("en-LK", { dateStyle: "medium" })} · Qty {order.servingSize}
          </p>
        </div>
        <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${displayStatus === "ACCEPTED" || displayStatus === "FULLY PAID" ? "bg-emerald-100 text-emerald-800" : displayStatus === "50% ADVANCE PAID" ? "bg-teal-100 text-teal-800" : displayStatus === "SENT" ? "bg-blue-100 text-blue-800" : displayStatus === "REJECTED" ? "bg-red-100 text-red-800" : displayStatus === "REVISION REQUESTED" ? "bg-purple-100 text-purple-800" : "bg-amber-100 text-amber-800"}`}>{displayStatus}</span>
      </div>

      {/* Section 2: Description */}
      <div className="mt-3 flex min-h-[56px] items-start">
        <h3 className="font-headline text-lg font-bold leading-snug">{order.customDescription}</h3>
      </div>

      {/* Section 3: Reference Inspiration Image */}
      <div className="mt-3">
        {order.referenceImageUrl ? (
          <div className="flex h-[176px] flex-col overflow-hidden rounded-xl border border-outline-variant/60 bg-surface-container-low">
            {/* Customer-supplied URLs cannot be restricted to Next.js configured image hosts. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={order.referenceImageUrl} alt="Reference selected for this customized order" referrerPolicy="no-referrer" className="h-[144px] w-full object-cover" />
            <p className="flex flex-1 items-center px-3 text-xs font-bold text-on-surface-variant">Your selected inspiration</p>
          </div>
        ) : (
          <div className="flex h-[176px] items-center justify-center rounded-xl border border-dashed border-outline-variant/60 bg-surface-container-low/50 px-4 text-center text-xs text-on-surface-variant">
            No reference image attached
          </div>
        )}
      </div>

      {notice && <div role="status" aria-live="polite" className="mt-3 flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900"><span>{notice}</span><button type="button" onClick={() => setNotice("")} aria-label="Dismiss confirmation" className="font-bold">×</button></div>}
      {error && <div role="alert" className="mt-3 flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"><span>{error}</span><button type="button" onClick={() => setError("")} aria-label="Dismiss error" className="font-bold">×</button></div>}

      {/* Section 4: Quotation Pricing & Owner Notes */}
      <div className="mt-3 flex min-h-[180px] flex-1 flex-col justify-between gap-3">
        {!quotation ? (
          <div className="flex flex-1 items-center rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
            The owner is reviewing ingredients and costs. Your quotation will appear here.
          </div>
        ) : (
          <>
            <div className="flex min-h-[108px] flex-col justify-center rounded-xl bg-primary p-3.5 text-white">
              <span className="text-xs opacity-80">Total quoted price</span>
              <p className="mt-0.5 text-2xl font-bold">{formatLKR(quotation.totalQuotedPrice)}</p>
              <p className="mt-1 text-xs opacity-80">A 50% advance ({formatLKR(quotation.advancePayment)}) is due after you accept the quotation.</p>
            </div>
            <div className="min-h-[60px] rounded-lg bg-surface-container-low px-3 py-2 text-xs leading-5 text-on-surface-variant">
              {quotation.notes ? (
                <p className="whitespace-pre-line"><b>Owner notes:</b> {quotation.notes}</p>
              ) : (
                <p className="text-on-surface-variant/75">No additional owner notes.</p>
              )}
            </div>
          </>
        )}
      </div>

      {/* Section 5: Customer Decision / Payment Footer */}
      <div className="mt-4 flex min-h-[164px] flex-col justify-end border-t border-outline-variant/50 pt-3">
        {!quotation ? (
          <div className="rounded-xl border border-dashed border-outline-variant/60 bg-surface-container-low/50 p-3.5 text-center text-xs text-on-surface-variant">
            Actions will appear here once Hasi sends your quotation.
          </div>
        ) : quotation.status === "SENT" ? (
          <div>
            <textarea value={revision} onChange={(e) => setRevision(e.target.value)} rows={2} className="w-full rounded-lg border border-outline-variant bg-white px-3 py-2 text-xs outline-none focus:border-primary" placeholder="Describe changes here if you want a revision" />
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button disabled={busy} onClick={() => void respond("ACCEPT")} className="rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-white">Accept quotation</button>
              <button disabled={busy || revision.trim().length < 5} onClick={() => void respond("REVISION")} className="rounded-lg border border-primary px-3.5 py-2 text-xs font-bold text-primary">Request revision</button>
              <button disabled={busy} onClick={() => void respond("REJECT")} className="rounded-lg px-3 py-2 text-xs font-bold text-red-700">Reject</button>
            </div>
          </div>
        ) : quotation.status === "ACCEPTED" ? (
          <div className="space-y-2.5">
            {paymentStage === "UNPAID" && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
                <p className="text-xs font-bold text-emerald-900">Quotation accepted — 50% advance required</p>
                <p className="mt-1 text-xs text-emerald-800">
                  Pay the 50% advance ({formatLKR(advanceAmount)}) via PayHere to confirm your order.
                </p>
                <div className="mt-2.5">
                  <Link
                    href={`/checkout/${encodeURIComponent(order.id)}`}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:opacity-90"
                  >
                    <span className="material-symbols-outlined text-base">payments</span>
                    Checkout &amp; Pay 50% Advance ({formatLKR(advanceAmount)})
                  </Link>
                </div>
              </div>
            )}

            {paymentStage === "ADVANCE_PAID" && (
              <div className="space-y-2">
                {paymentSummary?.fullPaymentNotified && (
                  <div
                    role="status"
                    className="rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-950"
                  >
                    <p className="font-bold">Full payment requested by Hasi</p>
                    <p className="mt-0.5">
                      Complete the remaining {formatLKR(remainingAmount)} so delivery can be scheduled.
                    </p>
                  </div>
                )}

                <div className="rounded-xl border border-teal-200 bg-teal-50 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-teal-900">50% Advance Paid</p>
                    <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[11px] font-bold text-teal-800">
                      Paid {formatLKR(paidAmount)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-teal-800">
                    Status: <b>{order.status.replaceAll("_", " ")}</b> · Balance: <b>{formatLKR(remainingAmount)}</b>
                  </p>
                  <div className="mt-2.5">
                    <Link
                      href={`/checkout/${encodeURIComponent(order.id)}`}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:opacity-90"
                    >
                      <span className="material-symbols-outlined text-base">payments</span>
                      Checkout &amp; Pay Balance ({formatLKR(remainingAmount)})
                    </Link>
                  </div>
                </div>
              </div>
            )}

            {paymentStage === "FULLY_PAID" && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-emerald-900">Full Payment Completed</p>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                    Paid {formatLKR(paidAmount)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-emerald-800">
                  Status: <b>{order.status.replaceAll("_", " ")}</b> · Ready for delivery coordination.
                </p>
                <div className="mt-2.5">
                  <Link
                    href={`/checkout/${encodeURIComponent(order.id)}`}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-4 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100/50"
                  >
                    <span className="material-symbols-outlined text-base">receipt_long</span>
                    View payment receipt
                  </Link>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-outline-variant/60 bg-surface-container-low p-3.5 text-center text-xs text-on-surface-variant">
            {quotation.status === "REJECTED"
              ? "Quotation rejected."
              : quotation.status === "EXPIRED"
                ? "This quotation has expired."
                : "Revision requested — waiting for updated quotation from Hasi."}
          </div>
        )}
      </div>
    </article>
  );
}
