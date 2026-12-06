"use client";

import { useMemo, useState } from "react";
import { submitCustomOrder } from "@/lib/api/quotations";
import type { CustomOrder } from "@/types/quotation";

const fieldClass =
  "mt-1.5 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2.5 text-sm text-on-surface outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15";

export default function CustomOrderForm({
  onCreated,
}: {
  onCreated: (order: CustomOrder) => void;
}) {
  const minimumDate = useMemo(() => {
    const date = new Date();
    date.setDate(date.getDate() + 3);
    return date.toISOString().slice(0, 10);
  }, []);
  const [form, setForm] = useState({
    description: "",
    quantity: 1,
    requestedDate: minimumDate,
    occasion: "",
    flavorPreferences: "",
    specialRequirements: "",
    referenceImageUrl: "",
    deliveryMethod: "PICKME_FLASH" as "PICKME_FLASH" | "OWNER_DELIVERY" | "PICKUP",
    deliveryAddress: "",
    deliveryPhone: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [submittedOrder, setSubmittedOrder] = useState<CustomOrder | null>(null);

  const update = (name: string, value: string | number) =>
    setForm((current) => ({ ...current, [name]: value }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setMessage("");
    setSubmittedOrder(null);
    try {
      const order = await submitCustomOrder(form);
      onCreated(order);
      setSubmittedOrder(order);
      setMessage("Request submitted. The owner can now prepare your quotation.");
      setForm((current) => ({
        ...current,
        description: "",
        quantity: 1,
        occasion: "",
        flavorPreferences: "",
        specialRequirements: "",
        referenceImageUrl: "",
      }));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not submit the request");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      onFocusCapture={(event) => {
        const input = event.target as HTMLInputElement;
        if (input.type === "number") input.select();
      }}
      onClick={(event) => {
        const input = event.target as HTMLInputElement;
        if (input.type === "number") input.select();
      }}
      className="rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-5 shadow-sm sm:p-7"
    >
      <div className="mb-6">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Tell us your idea</p>
        <h2 className="mt-1 font-headline text-2xl font-bold">Customized order request</h2>
        <p className="mt-2 text-sm text-on-surface-variant">Submit at least three days before your event. We will review it and send a transparent quotation.</p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <label className="sm:col-span-2 text-sm font-bold">What would you like us to make? *
          <textarea required minLength={10} maxLength={1500} rows={4} className={fieldClass} value={form.description} onChange={(e) => update("description", e.target.value)} placeholder="Example: A two-tier chocolate birthday cake with a floral theme..." />
        </label>
        <label className="text-sm font-bold">Quantity / servings *
          <input required type="number" min={1} max={100} className={fieldClass} value={form.quantity} onChange={(e) => update("quantity", Number(e.target.value))} />
        </label>
        <label className="text-sm font-bold">Preferred date *
          <input required type="date" min={minimumDate} className={fieldClass} value={form.requestedDate} onChange={(e) => update("requestedDate", e.target.value)} />
        </label>
        <label className="text-sm font-bold">Occasion
          <input className={fieldClass} value={form.occasion} onChange={(e) => update("occasion", e.target.value)} placeholder="Birthday, wedding, office event..." />
        </label>
        <label className="text-sm font-bold">Flavour preferences
          <input className={fieldClass} value={form.flavorPreferences} onChange={(e) => update("flavorPreferences", e.target.value)} placeholder="Chocolate, vanilla, less sweet..." />
        </label>
        <label className="sm:col-span-2 text-sm font-bold">Special requirements
          <textarea rows={3} className={fieldClass} value={form.specialRequirements} onChange={(e) => update("specialRequirements", e.target.value)} placeholder="Colours, wording, allergies or dietary notes" />
        </label>
        <label className="sm:col-span-2 text-sm font-bold">Reference image link (optional)
          <input type="url" className={fieldClass} value={form.referenceImageUrl} onChange={(e) => update("referenceImageUrl", e.target.value)} placeholder="https://..." />
          <span className="mt-1 block text-xs font-normal text-on-surface-variant">Paste a shareable image link. File upload is not enabled in the current project storage setup.</span>
        </label>
        <label className="text-sm font-bold">Delivery method
          <select className={fieldClass} value={form.deliveryMethod} onChange={(e) => update("deliveryMethod", e.target.value)}>
            <option value="PICKME_FLASH">PickMe Flash</option>
            <option value="OWNER_DELIVERY">Owner delivery</option>
            <option value="PICKUP">Customer pickup</option>
          </select>
        </label>
        <label className="text-sm font-bold">Contact number
          <input className={fieldClass} value={form.deliveryPhone} onChange={(e) => update("deliveryPhone", e.target.value)} placeholder="07X XXX XXXX" />
        </label>
        {form.deliveryMethod !== "PICKUP" && (
          <label className="sm:col-span-2 text-sm font-bold">Delivery address
            <textarea rows={2} className={fieldClass} value={form.deliveryAddress} onChange={(e) => update("deliveryAddress", e.target.value)} />
          </label>
        )}
      </div>

      {submittedOrder && <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"><p className="font-bold">Request submitted successfully</p><p className="mt-1">Request number: <b>{submittedOrder.orderNumber}</b></p><p>Status: <b>Pending owner review</b></p><p className="mt-2">The owner will review your requirements and prepare a quotation.</p></div>}
      {message && !submittedOrder && <div className="mt-5 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{message}</div>}
      <button disabled={submitting} className="mt-6 w-full rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:opacity-90 disabled:opacity-60">
        {submitting ? "Submitting request..." : "Submit customized order request"}
      </button>
    </form>
  );
}
