"use client";

import { useMemo, useState } from "react";
import { formatLKR } from "@/lib/utils/currency";
import { saveQuotation, sendQuotation } from "@/lib/api/quotations";
import type { CustomOrder, IngredientOption } from "@/types/quotation";

const inputClass = "w-full rounded-lg border border-outline-variant bg-white px-3 py-2 text-sm outline-none focus:border-primary";

export default function QuotationCalculator({ order, ingredients, onUpdated }: { order: CustomOrder; ingredients: IngredientOption[]; onUpdated: (order: CustomOrder) => void }) {
  const existing = order.quotation;
  const [lines, setLines] = useState<Array<{ ingredientId: string; quantity: number }>>(
    existing?.ingredients.map((item) => ({ ingredientId: item.ingredientId, quantity: item.quantity })) ?? [{ ingredientId: "", quantity: 1 }],
  );
  const [labourCost, setLabourCost] = useState(existing?.labourCost ?? 0);
  const [additionalExpenses, setAdditionalExpenses] = useState(existing?.additionalExpenses ?? 0);
  const [deliveryFee, setDeliveryFee] = useState(existing?.deliveryFee ?? 0);
  const [profitMarginPercent, setProfitMarginPercent] = useState(existing?.profitMarginPercent ?? 20);
  const [validUntil, setValidUntil] = useState(existing?.validUntil?.slice(0, 10) ?? "");
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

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

  const updateLine = (index: number, values: Partial<(typeof lines)[number]>) => setLines((current) => current.map((line, lineIndex) => lineIndex === index ? { ...line, ...values } : line));
  const save = async () => {
    setBusy(true); setMessage("");
    try {
      const updated = await saveQuotation(order.id, { ingredients: lines.filter((line) => line.ingredientId), labourCost, additionalExpenses, deliveryFee, profitMarginPercent, validUntil: validUntil || undefined, notes });
      onUpdated(updated); setMessage("Draft quotation saved with current ingredient prices.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not save quotation"); }
    finally { setBusy(false); }
  };
  const send = async () => {
    const quotationId = order.quotation?.id;
    if (!quotationId) { setMessage("Save the quotation before sending it."); return; }
    setBusy(true); setMessage("");
    try { onUpdated(await sendQuotation(quotationId)); setMessage("Quotation sent to the customer."); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not send quotation"); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-5">
        <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-primary">Request {order.orderNumber}</p><h2 className="mt-1 font-headline text-2xl font-bold">Prepare quotation</h2></div><span className="rounded-full bg-surface-container px-3 py-1 text-xs font-bold">{order.quotation?.status ?? order.status.replaceAll("_", " ")}</span></div>
        <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-xs text-on-surface-variant">Customer</dt><dd className="font-bold">{order.customer.name}</dd></div><div><dt className="text-xs text-on-surface-variant">Preferred date</dt><dd className="font-bold">{new Date(order.requestedDate).toLocaleDateString("en-LK", { dateStyle: "medium" })}</dd></div><div><dt className="text-xs text-on-surface-variant">Quantity</dt><dd className="font-bold">{order.servingSize}</dd></div><div><dt className="text-xs text-on-surface-variant">Delivery</dt><dd className="font-bold">{order.deliveryMethod.replaceAll("_", " ")}</dd></div></dl>
        <div className="mt-4 rounded-lg bg-surface-container-low p-4 text-sm"><b>Request:</b> {order.customDescription}{order.customerNotes && <p className="mt-2"><b>Special requirements:</b> {order.customerNotes}</p>}{order.flavorPreferences && <p className="mt-2"><b>Flavour:</b> {order.flavorPreferences}</p>}</div>
      </section>

      <section className="rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-5">
        <div className="flex items-center justify-between"><div><h3 className="font-headline text-xl font-bold">Ingredients</h3><p className="text-xs text-on-surface-variant">Costs use the inventory module&apos;s current unit prices.</p></div><button onClick={() => setLines((current) => [...current, { ingredientId: "", quantity: 1 }])} className="rounded-lg border border-primary px-3 py-2 text-xs font-bold text-primary">+ Add ingredient</button></div>
        <div className="mt-4 space-y-3">{lines.map((line, index) => { const selected = ingredients.find((item) => item.id === line.ingredientId); return <div key={index} className="grid items-end gap-2 rounded-lg bg-surface-container-low p-3 sm:grid-cols-[1fr_110px_115px_36px]"><label className="text-xs font-bold">Ingredient<select className={`${inputClass} mt-1`} value={line.ingredientId} onChange={(e) => updateLine(index, { ingredientId: e.target.value })}><option value="">Select...</option>{ingredients.map((item) => <option key={item.id} value={item.id}>{item.name} · {formatLKR(item.currentUnitPrice)}/{item.unit}</option>)}</select></label><label className="text-xs font-bold">Quantity<input type="number" min="0.001" step="0.001" className={`${inputClass} mt-1`} value={line.quantity} onChange={(e) => updateLine(index, { quantity: Number(e.target.value) })} /></label><div className="pb-2 text-right text-sm"><span className="block text-xs text-on-surface-variant">Line cost</span><b>{formatLKR((selected?.currentUnitPrice ?? 0) * line.quantity)}</b></div><button aria-label="Remove ingredient" onClick={() => setLines((current) => current.filter((_, lineIndex) => lineIndex !== index))} className="mb-1 text-xl text-red-600">×</button></div>; })}</div>
      </section>

      <section className="rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-5">
        <h3 className="font-headline text-xl font-bold">Cost and selling price</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2"><label className="text-xs font-bold">Labour cost (LKR)<input type="number" min="0" step="0.01" className={`${inputClass} mt-1`} value={labourCost} onChange={(e) => setLabourCost(Number(e.target.value))} /></label><label className="text-xs font-bold">Additional expenses (LKR)<input type="number" min="0" step="0.01" className={`${inputClass} mt-1`} value={additionalExpenses} onChange={(e) => setAdditionalExpenses(Number(e.target.value))} /></label><label className="text-xs font-bold">Profit margin (%)<input type="number" min="0" step="0.01" className={`${inputClass} mt-1`} value={profitMarginPercent} onChange={(e) => setProfitMarginPercent(Number(e.target.value))} /></label><label className="text-xs font-bold">Delivery charge (LKR)<input type="number" min="0" step="0.01" className={`${inputClass} mt-1`} value={deliveryFee} onChange={(e) => setDeliveryFee(Number(e.target.value))} /></label><label className="text-xs font-bold">Valid until<input type="date" className={`${inputClass} mt-1`} value={validUntil} onChange={(e) => setValidUntil(e.target.value)} /></label><label className="text-xs font-bold">Customer note<input className={`${inputClass} mt-1`} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What is included, conditions..." /></label></div>
        <div className="mt-5 grid grid-cols-2 gap-3 text-sm sm:grid-cols-5"><div><span className="block text-xs text-on-surface-variant">Ingredients</span><b>{formatLKR(calculation.ingredientsCost)}</b></div><div><span className="block text-xs text-on-surface-variant">Base cost</span><b>{formatLKR(calculation.base)}</b></div><div><span className="block text-xs text-on-surface-variant">Profit</span><b>{formatLKR(calculation.profit)}</b></div><div><span className="block text-xs text-on-surface-variant">Selling price</span><b className="text-primary">{formatLKR(calculation.total)}</b></div><div><span className="block text-xs text-on-surface-variant">50% advance</span><b className="text-tertiary">{formatLKR(calculation.advance)}</b></div></div>
        {message && <p className="mt-4 rounded-lg bg-surface-container-low px-4 py-3 text-sm">{message}</p>}
        <div className="mt-5 flex flex-wrap gap-3"><button disabled={busy} onClick={() => void save()} className="rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60">{busy ? "Working..." : "Save draft quotation"}</button><button disabled={busy || !order.quotation || order.quotation.status === "SENT"} onClick={() => void send()} className="rounded-xl border border-primary px-5 py-2.5 text-sm font-bold text-primary disabled:opacity-40">Send to customer</button></div>
      </section>
    </div>
  );
}
