import { useEffect, useRef, useState } from "react";
import { MAX_ORDER_REASON_LENGTH, parseOrderReason, type OrderDetails } from "@/types/order";
import type { OrderAction } from "./OrderActions";
import { formatOrderDate, formatOrderMoney, statusLabels } from "./orderPresentation";

export function OrderActionDialog({ order, action, busy, blocked, error, onClose, onConfirm }: {
  order: OrderDetails;
  action: OrderAction;
  busy: boolean;
  blocked: boolean;
  error?: string;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const firstControl = useRef<HTMLButtonElement>(null);
  const reasonInput = useRef<HTMLTextAreaElement>(null);
  const [reason, setReason] = useState("");
  const [validation, setValidation] = useState("");
  const reasonRequired = action.action === "reject" || action.action === "cancel";

  useEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement;
    if (!element) return;
    element.showModal();
    firstControl.current?.focus();
    return () => {
      element.close();
      requestAnimationFrame(() => {
        if (element.open) return;
        if (previous instanceof HTMLElement && previous.isConnected && !previous.matches(":disabled")) previous.focus();
        else document.getElementById("order-inspection-heading")?.focus();
      });
    };
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby="order-action-title" aria-describedby="order-action-description"
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl border border-outline-variant bg-surface p-5 font-body text-on-surface shadow-lg backdrop:bg-on-surface/50 sm:p-6">
      <h2 id="order-action-title" className="font-headline text-2xl font-bold">{action.label}</h2>
      <p id="order-action-description" className="mt-2 text-sm text-on-surface-variant">
        {reasonRequired ? "This will move the demo order to Cancelled." : "Apply this change to the demo order?"}
      </p>
      <dl className="my-4 grid grid-cols-2 gap-3 wrap-anywhere rounded-lg bg-surface-container-low p-3 text-sm">
        <div><dt className="font-bold">Order</dt><dd className="break-all font-admin-mono">{order.orderNumber}</dd></div>
        <div><dt className="font-bold">Customer</dt><dd className="break-words">{order.customer.name}</dd></div>
        <div><dt className="font-bold">Current status</dt><dd>{statusLabels[order.status]}</dd></div>
        <div><dt className="font-bold">Requested date</dt><dd>{formatOrderDate(order.requestedDate, "Not provided")}</dd></div>
        <div><dt className="font-bold">Order total</dt><dd className="font-admin-mono">{formatOrderMoney(order.totalAmount)}</dd></div>
      </dl>
      <form noValidate aria-busy={busy} onSubmit={(event) => {
        event.preventDefault();
        if (busy || blocked) return;
        let value = "";
        try {
          if (reasonRequired) value = parseOrderReason(reason);
        } catch (issue) {
          setValidation(issue instanceof Error ? issue.message : "Enter a valid reason.");
          reasonInput.current?.focus();
          return;
        }
        onConfirm(value);
      }}>
        {reasonRequired && (
          <div className="space-y-2">
            <label htmlFor="order-action-reason" className="block text-sm font-bold">
              {action.action === "reject" ? "Rejection reason" : "Cancellation reason"}
            </label>
            <textarea ref={reasonInput} id="order-action-reason" required maxLength={MAX_ORDER_REASON_LENGTH} rows={3}
              value={reason} onChange={(event) => { setReason(event.target.value); setValidation(""); }}
              aria-invalid={Boolean(validation)} aria-describedby={validation ? "order-reason-count order-action-validation" : "order-reason-count"}
              className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest p-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" />
            <p id="order-reason-count" className="text-right text-xs text-on-surface-variant">{reason.length} / {MAX_ORDER_REASON_LENGTH}</p>
            {validation && <p id="order-action-validation" role="alert" className="text-sm text-error">{validation}</p>}
          </div>
        )}
        {error && <p role="alert" className="mt-3 rounded-lg bg-error-container p-3 text-sm text-error">{error}</p>}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button ref={firstControl} type="button" disabled={busy} onClick={onClose}
            className="min-h-11 rounded-lg border border-outline-variant px-4 text-sm font-bold focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60">Close</button>
          <button type="submit" disabled={busy || blocked}
            className="min-h-11 rounded-lg bg-primary px-4 text-sm font-bold text-white enabled:hover:bg-primary-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60">
            {busy ? "Applying…" : action.action === "reject" ? "Confirm rejection" : action.action === "cancel" ? "Confirm cancellation" : action.label}
          </button>
        </div>
      </form>
    </dialog>
  );
}
