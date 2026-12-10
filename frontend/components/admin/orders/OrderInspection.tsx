import type { ReactNode } from "react";
import { WhatsAppMessageLink } from "@/components/admin/WhatsAppMessageLink";
import { orderUpdateMessage, trackingMessage } from "@/lib/notifications/whatsapp";
import type { OrderDetails } from "@/types/order";
import { OrderStatusBadge, ReadError } from "./OrderQueue";
import { OrderActions, type OrderAction } from "./OrderActions";
import { PickMeTrackingForm } from "./PickMeTrackingForm";
import {
  deliveryLabels,
  formatOrderDate,
  formatOrderMoney,
  labelValue,
  safeTrackingHref,
} from "./orderPresentation";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-outline-variant/40 pt-4">
      <h3 className="mb-3 font-headline text-2xl font-bold text-on-surface">{title}</h3>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-bold text-on-surface-variant">{label}</dt>
      <dd className="mt-1 wrap-anywhere whitespace-pre-wrap text-sm text-on-surface">{children}</dd>
    </div>
  );
}

type InspectionInteractions = {
  demoMode: boolean;
  busy: boolean;
  trackingDraft?: string;
  onTrackingChange: (value: string) => void;
  onTrackingSave: (url: string) => void;
  onAction: (action: OrderAction) => void;
};

function InspectionDetails({ order, deliveryView, interactions }: {
  order: OrderDetails; deliveryView: boolean; interactions: InspectionInteractions;
}) {
  const showTrackingForm = order.deliveryMethod === "PICKME_FLASH" &&
    (deliveryView || order.status === "READY_FOR_DELIVERY" || order.status === "OUT_FOR_DELIVERY");
  const actions = <OrderActions order={order} deliveryView={deliveryView} demoMode={interactions.demoMode}
    busy={interactions.busy} onAction={interactions.onAction} />;
  const trackingHref = safeTrackingHref(order.pickMeTrackingUrl);
  const tracking = order.deliveryMethod === "PICKME_FLASH" && order.status === "OUT_FOR_DELIVERY" && trackingHref
    ? trackingMessage(order.orderNumber, trackingHref)
    : null;
  const notification = tracking ?? orderUpdateMessage(order);
  const amounts = [
    ["Subtotal", order.subtotal], ["Discount", order.discountAmount],
    ["Delivery fee", order.deliveryFee], ["Total", order.totalAmount],
  ];
  const lifecycle = [
    ["Confirmed", order.confirmedAt], ["Prepared", order.preparedAt],
    ["Delivered", order.deliveredAt], ["Cancelled", order.cancelledAt],
  ].filter(([, at]) => at !== null);

  const customer = (
      <Section title="Customer information">
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Customer">{order.customer.name}</Field>
          <Field label="Email">{order.customer.email || "Not provided"}</Field>
          <Field label="Phone">{order.customer.phone || "Not provided"}</Field>
        </dl>
      </Section>
  );
  const delivery = (
      <Section title="Delivery information">
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Delivery method">{deliveryLabels[order.deliveryMethod]}</Field>
          <Field label="Delivery phone">{order.deliveryPhone || "Not provided"}</Field>
          <Field label="Requested date">{formatOrderDate(order.requestedDate, "Not provided")}</Field>
          <Field label="Scheduled date">{formatOrderDate(order.deliveryDate, "Not scheduled")}</Field>
          <Field label="Delivery address">{order.deliveryAddress || "Not provided"}</Field>
          <Field label="Delivery notes">{order.deliveryNotes || "No notes"}</Field>
          {!showTrackingForm && order.deliveryMethod === "PICKME_FLASH" && (
            <Field label="PickMe Flash tracking">
              {trackingHref ? (
                <a href={trackingHref} target="_blank" rel="noopener noreferrer"
                  className="font-bold text-primary underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                  Open tracking link <span className="sr-only">(opens in a new tab)</span>
                </a>
              ) : order.pickMeTrackingUrl ? "Tracking link unavailable" : "No tracking link"}
            </Field>
          )}
        </dl>
      </Section>
  );
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="break-all font-admin-mono text-sm text-primary">{order.orderNumber}</p>
          <p className="mt-1 text-sm text-on-surface-variant">{labelValue(order.orderType)} order · Created {formatOrderDate(order.createdAt, "Not provided", true)}</p>
        </div>
        <OrderStatusBadge status={order.status} />
      </div>
      {deliveryView ? <>{delivery}{customer}</> : <>{customer}{delivery}</>}
      {showTrackingForm && (
        <PickMeTrackingForm order={order} draft={interactions.trackingDraft} demoMode={interactions.demoMode}
          busy={interactions.busy} onChange={interactions.onTrackingChange} onSave={interactions.onTrackingSave} />
      )}
      {!interactions.demoMode && notification && (
        <Section title="Customer notification">
          <WhatsAppMessageLink
            phone={order.customer.phone}
            message={notification}
            label={tracking ? "Send tracking via WhatsApp" : "Send via WhatsApp"}
          />
        </Section>
      )}
      {deliveryView && actions}
      <Section title="Order items">
        {order.items.length ? (
          <ul className="divide-y divide-outline-variant/35">
            {order.items.map((item) => (
              <li key={item.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                <div className="min-w-0 wrap-anywhere">
                  <p className="break-words font-bold text-on-surface">{item.quantity} × {item.itemName}</p>
                  <p className="text-xs text-on-surface-variant">{formatOrderMoney(item.unitPrice)} each</p>
                  {item.notes && <p className="break-words text-xs text-on-surface-variant">{item.notes}</p>}
                </div>
                <span className="min-w-0 wrap-anywhere font-admin-mono text-on-surface">{formatOrderMoney(item.subtotal)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-on-surface-variant">No items recorded.</p>}
        <dl aria-label="Pricing summary" className="mt-3 space-y-2 border-t border-outline-variant/40 pt-3 text-sm">
          {amounts.map(([label, value]) => (
            <div key={label} className={`flex flex-wrap justify-between gap-2 ${label === "Total" ? "font-bold text-primary" : "text-on-surface"}`}>
              <dt>{label}</dt><dd className="min-w-0 wrap-anywhere font-admin-mono">{formatOrderMoney(value)}</dd>
            </div>
          ))}
        </dl>
      </Section>
      <Section title="Payment records">
        {order.paymentRecords.length ? (
          <ul className="divide-y divide-outline-variant/35">
            {order.paymentRecords.map((payment, index) => (
              <li key={index} className="flex flex-wrap items-start justify-between gap-2 py-2 text-sm">
                <div>
                  <p className="font-bold text-on-surface">{labelValue(payment.method)} · {labelValue(payment.status)}</p>
                  <p className="text-xs text-on-surface-variant">{formatOrderDate(payment.paidAt, "No payment date", true)}</p>
                </div>
                <span className="min-w-0 wrap-anywhere font-admin-mono text-on-surface">{formatOrderMoney(payment.amount)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-on-surface-variant">No payment records.</p>}
      </Section>
      <Section title="Order notes">
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Customer notes">{order.customerNotes || "No notes"}</Field>
          <Field label="Owner notes">{order.ownerNotes || "No notes"}</Field>
        </dl>
      </Section>
      <Section title="Status history">
        {order.statusHistory.length ? (
          <ol className="space-y-3 border-l border-outline-variant pl-3">
            {[...order.statusHistory].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map((entry) => (
              <li key={entry.id}>
                <p className="text-sm font-bold text-on-surface"><OrderStatusBadge status={entry.status} /></p>
                <p className="mt-1 text-xs text-on-surface-variant">{formatOrderDate(entry.createdAt, "No timestamp", true)}</p>
                {entry.note && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-on-surface">{entry.note}</p>}
              </li>
            ))}
          </ol>
        ) : <p className="text-sm text-on-surface-variant">No history recorded.</p>}
        {lifecycle.length > 0 && (
          <dl aria-label="Lifecycle timestamps" className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {lifecycle.map(([label, at]) => <Field key={label} label={label ?? ""}>{formatOrderDate(at ?? null, "Not recorded", true)}</Field>)}
          </dl>
        )}
      </Section>
      {!deliveryView && actions}
    </>
  );
}

export function OrderInspection({ selectedId, order, error, onBack, onRetry, deliveryView = false, interactions }: {
  selectedId: string | null;
  order?: OrderDetails;
  error?: string;
  onBack: () => void;
  onRetry: () => void;
  deliveryView?: boolean;
  interactions: InspectionInteractions;
}) {
  return (
    <section aria-labelledby="order-inspection-heading" className="min-w-0 space-y-4 rounded-xl border border-outline-variant/40 bg-surface-container-low p-4 sm:p-5">
      {selectedId && <button type="button" onClick={onBack}
        className="inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm font-bold text-primary hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
        <span aria-hidden="true" className="material-symbols-outlined text-xl">arrow_back</span> Back to orders
      </button>}
      <h2 id="order-inspection-heading" tabIndex={-1} className="font-headline text-2xl font-bold text-on-surface">{deliveryView ? "Delivery inspection" : "Order inspection"}</h2>
      {!selectedId ? <p className="text-sm text-on-surface-variant">Select an order to view its details.</p>
        : error ? <ReadError message={error} onRetry={onRetry} />
          : !order ? <p role="status" className="text-sm text-on-surface-variant">Loading order details…</p>
            : <InspectionDetails order={order} deliveryView={deliveryView} interactions={interactions} />}
    </section>
  );
}
