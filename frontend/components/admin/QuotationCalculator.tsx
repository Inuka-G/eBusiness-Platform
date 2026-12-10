"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { buildWhatsAppHref } from "@/components/admin/delivery/WhatsAppPhoneButton";
import { formatLKR } from "@/lib/utils/currency";
import { notifyCustomOrderFullPayment, saveQuotation, sendQuotation } from "@/lib/api/quotations";
import type { CustomOrder, IngredientOption } from "@/types/quotation";

const inputClass = "w-full rounded-lg border border-outline-variant bg-white px-3 py-2 text-sm outline-none focus:border-primary";
type Line = { ingredientId: string; quantity: number };
type Feedback = { type: "success" | "error" | "info"; text: string };

export default function QuotationCalculator({ order, ingredients, onUpdated }: { order: CustomOrder; ingredients: IngredientOption[]; onUpdated: (order: CustomOrder) => void }) {
  const existing = order.quotation;
  const [lines, setLines] = useState<Line[]>(existing?.ingredients.map((item) => ({ ingredientId: item.ingredientId, quantity: item.quantity })) ?? [{ ingredientId: "", quantity: 1 }]);
  const [labourCost, setLabourCost] = useState(existing?.labourCost ?? 0);
  const [additionalExpenses, setAdditionalExpenses] = useState(existing?.additionalExpenses ?? 0);
  const [deliveryFee, setDeliveryFee] = useState(existing?.deliveryFee ?? 0);
  const [profitMarginPercent, setProfitMarginPercent] = useState(existing?.profitMarginPercent ?? 20);
  const [validUntil, setValidUntil] = useState(existing?.validUntil?.slice(0, 10) ?? "");
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [notifying, setNotifying] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [confirmSend, setConfirmSend] = useState(false);

  const paymentSummary = order.paymentSummary;
  const paymentStage = paymentSummary?.paymentStage ?? "UNPAID";
  const quotationLocked = existing?.status === "ACCEPTED" || (paymentSummary?.paidAmount ?? 0) > 0;
  const customerPhone = order.deliveryPhone || order.customer.phone;
  const fullPaymentWhatsAppHref = customerPhone && paymentSummary
    ? buildWhatsAppHref(
        customerPhone,
        `Hello ${order.customer.name}, your custom order ${order.orderNumber} is ready for the next step. Please complete the remaining balance of ${formatLKR(paymentSummary.remainingAmount)} on Hasi's Home Made so we can arrange delivery.`,
      )
    : null;

  const notifyFullPayment = async () => {
    setNotifying(true);
    setFeedback(null);
    try {
      const updated = await notifyCustomOrderFullPayment(order.id);
      onUpdated(updated);
      setFeedback({
        type: "success",
        text: "Customer has been notified to pay the remaining full payment.",
      });
    } catch (error) {
      setFeedback({
        type: "error",
        text: error instanceof Error ? error.message : "Could not send full payment notification",
      });
    } finally {
      setNotifying(false);
    }
  };

  const calculation = useMemo(() => {
    const ingredientsCost = lines.reduce((total, line) => {
      const ingredient = ingredients.find((item) => item.id === line.ingredientId);
      return total + (ingredient?.currentUnitPrice ?? 0) * (Number(line.quantity) || 0);
    }, 0);
    const base = ingredientsCost + Number(labourCost) + Number(additionalExpenses);
    const profit = base * (Number(profitMarginPercent) / 100);
    const total = base + profit + Number(deliveryFee);
    return { ingredientsCost, base, profit, total, advance: total * 0.5 };
  }, [lines, ingredients, labourCost, additionalExpenses, deliveryFee, profitMarginPercent]);

  const updateLine = (index: number, values: Partial<Line>) => setLines((current) => current.map((line, lineIndex) => lineIndex === index ? { ...line, ...values } : line));
  const save = async () => {
    setBusy(true); setFeedback(null);
    try {
      const updated = await saveQuotation(order.id, { ingredients: lines.filter((line) => line.ingredientId), labourCost, additionalExpenses, deliveryFee, profitMarginPercent, validUntil: validUntil || undefined, notes });
      onUpdated(updated); setFeedback({ type: "success", text: "Draft quotation saved successfully. You can now preview and send it to the customer." });
    } catch (error) { setFeedback({ type: "error", text: error instanceof Error ? error.message : "Could not save quotation" }); }
    finally { setBusy(false); }
  };
  const send = async () => {
    const quotationId = order.quotation?.id;
    if (!quotationId) { setFeedback({ type: "error", text: "Save the quotation before sending it." }); return; }
    setBusy(true); setFeedback(null);
    try { onUpdated(await sendQuotation(quotationId)); setFeedback({ type: "success", text: "Quotation sent successfully. The customer can now accept, reject, or request a revision." }); setConfirmSend(false); }
    catch (error) { setFeedback({ type: "error", text: error instanceof Error ? error.message : "Could not send quotation" }); }
    finally { setBusy(false); }
  };

  const revisionNote = existing?.notes?.split("Customer revision request:")[1]?.trim();

  return (
    <div className="space-y-6" onClick={(event) => { const input = event.target as HTMLInputElement; if (input.type === "number") input.select(); }}>
      {feedback && (
        <div role={feedback.type === "error" ? "alert" : "status"} aria-live="polite" className={`fixed right-4 top-4 z-[60] flex max-w-md items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-xl ${feedback.type === "error" ? "border-red-200 bg-red-50 text-red-800" : feedback.type === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-blue-200 bg-blue-50 text-blue-900"}`}>
          <span className="mt-0.5 font-bold">{feedback.type === "error" ? "Action failed" : feedback.type === "success" ? "Success" : "Information"}</span>
          <span className="flex-1">{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Dismiss notification" className="font-bold">×</button>
        </div>
      )}
      <section className="rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-5">
        <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-primary">Request {order.orderNumber}</p><h2 className="mt-1 font-headline text-2xl font-bold">Prepare quotation</h2></div><span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">{existing?.status ?? order.status.replaceAll("_", " ")}</span></div>
        <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-xs text-on-surface-variant">Customer</dt><dd className="font-bold">{order.customer.name}</dd></div><div><dt className="text-xs text-on-surface-variant">Preferred date</dt><dd className="font-bold">{new Date(order.requestedDate).toLocaleDateString("en-LK", { dateStyle: "medium" })}</dd></div><div><dt className="text-xs text-on-surface-variant">Quantity</dt><dd className="font-bold">{order.servingSize}</dd></div><div><dt className="text-xs text-on-surface-variant">Delivery</dt><dd className="font-bold">{order.deliveryMethod.replaceAll("_", " ")}</dd></div></dl>
        {order.referenceImageUrl && (
          <div className="mt-4 overflow-hidden rounded-xl border border-outline-variant/60 bg-surface-container-low">
            {/* Customer-supplied URLs cannot be restricted to Next.js configured image hosts. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={order.referenceImageUrl} alt="Customer reference for this customized order" referrerPolicy="no-referrer" className="h-64 w-full object-cover sm:h-80" />
            <div className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
              <span className="font-bold">Customer&apos;s visual reference</span>
              <a href={order.referenceImageUrl} target="_blank" rel="noreferrer" className="font-bold text-primary underline">Open full image</a>
            </div>
          </div>
        )}
        <div className="mt-4 rounded-lg bg-surface-container-low p-4 text-sm"><b>Request:</b> {order.customDescription}{order.customerNotes && <p className="mt-2"><b>Special requirements:</b> {order.customerNotes}</p>}{order.flavorPreferences && <p className="mt-2"><b>Flavour:</b> {order.flavorPreferences}</p>}</div>
        {revisionNote && <div className="mt-4 rounded-xl border border-purple-200 bg-purple-50 p-4 text-sm text-purple-900"><p className="font-bold">Customer requested a revision</p><p className="mt-1">“{revisionNote}”</p></div>}
      </section>

      {existing?.status === "ACCEPTED" && paymentSummary && (
        <section className="rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-primary">Customer payment &amp; fulfilment</p>
              <h3 className="mt-1 font-headline text-xl font-bold">Payment Status</h3>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                paymentStage === "FULLY_PAID"
                  ? "bg-emerald-100 text-emerald-800"
                  : paymentStage === "ADVANCE_PAID"
                    ? "bg-teal-100 text-teal-800"
                    : "bg-amber-100 text-amber-800"
              }`}
            >
              {paymentStage === "FULLY_PAID"
                ? "100% FULLY PAID"
                : paymentStage === "ADVANCE_PAID"
                  ? "50% ADVANCE PAID"
                  : "AWAITING 50% ADVANCE"}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div className="rounded-lg bg-surface-container-low p-3">
              <span className="block text-xs text-on-surface-variant">Total quoted</span>
              <b>{formatLKR(paymentSummary.totalAmount)}</b>
            </div>
            <div className="rounded-lg bg-surface-container-low p-3">
              <span className="block text-xs text-on-surface-variant">50% advance</span>
              <b>{formatLKR(paymentSummary.advanceAmount)}</b>
            </div>
            <div className="rounded-lg bg-surface-container-low p-3">
              <span className="block text-xs text-on-surface-variant">Paid so far</span>
              <b className="text-emerald-700">{formatLKR(paymentSummary.paidAmount)}</b>
            </div>
            <div className="rounded-lg bg-surface-container-low p-3">
              <span className="block text-xs text-on-surface-variant">Remaining balance</span>
              <b className="text-primary">{formatLKR(paymentSummary.remainingAmount)}</b>
            </div>
          </div>

          {paymentStage === "UNPAID" && (
            <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Customer accepted this quotation. Waiting for the 50% advance payment ({formatLKR(paymentSummary.advanceAmount)}) before order confirmation.
            </p>
          )}

          {paymentStage === "ADVANCE_PAID" && (
            <div className="mt-4 space-y-3 rounded-xl border border-teal-200 bg-teal-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold text-teal-950">
                  50% advance received ({formatLKR(paymentSummary.paidAmount)}) — Order is {order.status.replaceAll("_", " ")}
                </p>
                {paymentSummary.fullPaymentNotified && paymentSummary.fullPaymentNotifiedAt && (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                    Notified {new Date(paymentSummary.fullPaymentNotifiedAt).toLocaleString("en-LK", { dateStyle: "medium", timeStyle: "short" })}
                  </span>
                )}
              </div>
              <p className="text-xs text-teal-900">
                Notify the customer when the custom order is ready for the remaining 50% balance ({formatLKR(paymentSummary.remainingAmount)}).
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={notifying}
                  onClick={() => void notifyFullPayment()}
                  className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:opacity-90 disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-lg">notifications_active</span>
                  {notifying
                    ? "Notifying customer..."
                    : paymentSummary.fullPaymentNotified
                      ? "Notify full payment again"
                      : "Notify full payment"}
                </button>
                {fullPaymentWhatsAppHref && (
                  <a
                    href={fullPaymentWhatsAppHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#25D366]/50 bg-white px-4 py-2.5 text-xs font-bold text-[#128C7E] transition hover:bg-[#25D366]/10"
                  >
                    WhatsApp reminder
                  </a>
                )}
              </div>
            </div>
          )}

          {paymentStage === "FULLY_PAID" && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <div>
                <p className="text-sm font-bold text-emerald-950">
                  Full amount paid ({formatLKR(paymentSummary.paidAmount)})
                </p>
                <p className="mt-1 text-xs text-emerald-800">
                  This custom order is now in the Delivery queue ({order.status.replaceAll("_", " ")}).
                </p>
              </div>
              <Link
                href={`/admin/delivery?q=${encodeURIComponent(order.orderNumber)}`}
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:opacity-90"
              >
                <span className="material-symbols-outlined text-lg">local_shipping</span>
                Open Delivery Page
              </Link>
            </div>
          )}

          {paymentSummary.payments.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                Payment transactions
              </p>
              <div className="space-y-2">
                {paymentSummary.payments.map((payment) => (
                  <div
                    key={payment.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-outline-variant/40 bg-surface-container-low px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-bold">{formatLKR(payment.amount)}</span>{" "}
                      <span className="text-on-surface-variant">
                        · {payment.status} · {payment.method}
                        {payment.payherePaymentId ? ` · Ref ${payment.payherePaymentId}` : ""}
                      </span>
                    </div>
                    <span className="text-on-surface-variant">
                      {payment.paidAt
                        ? `Paid ${new Date(payment.paidAt).toLocaleString("en-LK", { dateStyle: "medium", timeStyle: "short" })}`
                        : `Created ${new Date(payment.createdAt).toLocaleString("en-LK", { dateStyle: "medium", timeStyle: "short" })}`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      <section className="rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-5">
        <div className="flex items-center justify-between"><div><h3 className="font-headline text-xl font-bold">Ingredients</h3><p className="text-xs text-on-surface-variant">Costs use the inventory module&apos;s current unit prices.</p></div>{ingredients.length > 0 && <button onClick={() => setLines((current) => [...current, { ingredientId: "", quantity: 1 }])} className="rounded-lg border border-primary px-3 py-2 text-xs font-bold text-primary">+ Add ingredient</button>}</div>
        {ingredients.length === 0 ? <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900"><p className="font-bold">No ingredients are available.</p><p className="mt-1">Add ingredients, units, stock quantities and current prices in Inventory before preparing a quotation.</p><Link href="/admin/inventory" className="mt-3 inline-block font-bold text-primary underline">Go to Inventory</Link></div> :
          <div className="mt-4 space-y-3">{lines.map((line, index) => { const selected = ingredients.find((item) => item.id === line.ingredientId); const insufficient = Boolean(selected && line.quantity > selected.currentStock - selected.reservedStock); return <div key={index} className="rounded-lg bg-surface-container-low p-3"><div className="grid items-end gap-2 sm:grid-cols-[1fr_110px_115px_36px]"><label className="text-xs font-bold">Ingredient<select className={`${inputClass} mt-1`} value={line.ingredientId} onChange={(event) => updateLine(index, { ingredientId: event.target.value })}><option value="">Select...</option>{ingredients.map((item) => <option key={item.id} value={item.id}>{item.name} · {formatLKR(item.currentUnitPrice)}/{item.unit}</option>)}</select></label><label className="text-xs font-bold">Quantity<input type="number" min="0.001" step="0.001" className={`${inputClass} mt-1`} value={line.quantity} onChange={(event) => updateLine(index, { quantity: Number(event.target.value) })} /></label><div className="pb-2 text-right text-sm"><span className="block text-xs text-on-surface-variant">Line cost</span><b>{formatLKR((selected?.currentUnitPrice ?? 0) * line.quantity)}</b></div><button aria-label="Remove ingredient" onClick={() => setLines((current) => current.filter((_, lineIndex) => lineIndex !== index))} className="mb-1 text-xl text-red-600">×</button></div>{selected && <p className={`mt-2 text-xs ${insufficient ? "font-bold text-red-700" : "text-on-surface-variant"}`}>Available: {(selected.currentStock - selected.reservedStock).toFixed(3)} {selected.unit}{insufficient && " · Required quantity exceeds available stock"}</p>}</div>; })}</div>}
      </section>

      <section className="rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-5">
        <h3 className="font-headline text-xl font-bold">Cost and selling price</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2"><label className="text-xs font-bold">Labour cost (LKR)<input type="number" min="0" step="0.01" className={`${inputClass} mt-1`} value={labourCost} onChange={(event) => setLabourCost(Number(event.target.value))} /></label><label className="text-xs font-bold">Additional expenses (LKR)<input type="number" min="0" step="0.01" className={`${inputClass} mt-1`} value={additionalExpenses} onChange={(event) => setAdditionalExpenses(Number(event.target.value))} /></label><label className="text-xs font-bold">Profit margin (%)<input type="number" min="0" step="0.01" className={`${inputClass} mt-1`} value={profitMarginPercent} onChange={(event) => setProfitMarginPercent(Number(event.target.value))} /></label><label className="text-xs font-bold">Delivery charge (LKR)<input type="number" min="0" step="0.01" className={`${inputClass} mt-1`} value={deliveryFee} onChange={(event) => setDeliveryFee(Number(event.target.value))} /></label><label className="text-xs font-bold">Valid until<input type="date" className={`${inputClass} mt-1`} value={validUntil} onChange={(event) => setValidUntil(event.target.value)} /></label><label className="text-xs font-bold">Customer note<input className={`${inputClass} mt-1`} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="What is included, conditions..." /></label></div>
        <div className="mt-5 rounded-xl bg-surface-container-low p-4 text-xs text-on-surface-variant"><b className="text-on-surface">How it is calculated:</b> Ingredients + labour + expenses = base cost. Base cost + profit + delivery = selling price. The advance is 50% of the selling price.</div>
        <div className="mt-5 grid grid-cols-2 gap-3 text-sm sm:grid-cols-5"><div><span className="block text-xs text-on-surface-variant">Ingredients</span><b>{formatLKR(calculation.ingredientsCost)}</b></div><div><span className="block text-xs text-on-surface-variant">Base cost</span><b>{formatLKR(calculation.base)}</b></div><div><span className="block text-xs text-on-surface-variant">Profit</span><b>{formatLKR(calculation.profit)}</b></div><div><span className="block text-xs text-on-surface-variant">Selling price</span><b className="text-primary">{formatLKR(calculation.total)}</b></div><div><span className="block text-xs text-on-surface-variant">50% advance</span><b className="text-tertiary">{formatLKR(calculation.advance)}</b></div></div>
        {feedback && <p role={feedback.type === "error" ? "alert" : "status"} className={`mt-4 rounded-lg border px-4 py-3 text-sm ${feedback.type === "error" ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-900"}`}>{feedback.text}</p>}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button disabled={busy || quotationLocked || ingredients.length === 0} onClick={() => void save()} className="rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white disabled:opacity-40">{busy ? "Saving..." : "Save draft quotation"}</button>
          <button disabled={busy || quotationLocked || !order.quotation || order.quotation.status === "SENT"} onClick={() => { setFeedback({ type: "info", text: "Review the quotation carefully, then confirm sending it to the customer." }); setConfirmSend(true); }} className="rounded-xl border border-primary px-5 py-2.5 text-sm font-bold text-primary disabled:opacity-40">Preview &amp; send</button>
          {quotationLocked && <span className="text-xs font-medium text-on-surface-variant">Quotation is locked because the customer already accepted it.</span>}
        </div>
      </section>

      {confirmSend && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"><div role="dialog" aria-modal="true" aria-labelledby="send-quotation-title" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"><p className="text-xs font-bold uppercase tracking-wider text-primary">Final check</p><h3 id="send-quotation-title" className="mt-1 font-headline text-2xl font-bold">Send this quotation?</h3><div className="mt-4 space-y-2 rounded-xl bg-surface-container-low p-4 text-sm"><div className="flex justify-between"><span>Selling price</span><b>{formatLKR(order.quotation?.totalQuotedPrice ?? calculation.total)}</b></div><div className="flex justify-between"><span>50% advance</span><b>{formatLKR(order.quotation?.advancePayment ?? calculation.advance)}</b></div><div className="flex justify-between"><span>Valid until</span><b>{validUntil ? new Date(`${validUntil}T12:00:00`).toLocaleDateString("en-LK") : "Not set"}</b></div></div><p className="mt-4 text-sm text-on-surface-variant">The customer will be able to accept, reject or request a revision.</p><div className="mt-6 flex justify-end gap-3"><button onClick={() => setConfirmSend(false)} className="rounded-lg px-4 py-2 text-sm font-bold">Cancel</button><button disabled={busy} onClick={() => void send()} className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white">{busy ? "Sending..." : "Confirm & send"}</button></div></div></div>}
    </div>
  );
}
