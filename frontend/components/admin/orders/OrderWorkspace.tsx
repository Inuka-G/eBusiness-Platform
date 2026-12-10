"use client";

import { useState } from "react";
import { OrderActionDialog } from "./OrderActionDialog";
import { availableOrderActions, makeOrderActionRequest, type OrderAction } from "./OrderActions";
import { OrderInspection } from "@/components/admin/orders/OrderInspection";
import { OrderQueue } from "@/components/admin/orders/OrderQueue";
import { OrderStatusTabs } from "@/components/admin/orders/OrderStatusTabs";
import { useOrders } from "@/hooks/useOrders";
import { useOrderMutations } from "@/hooks/useOrderMutations";
import { isOrderMockMode, orderData } from "@/lib/api/orders";
import type { OrderDetails } from "@/types/order";
import { DELIVERY_STATUSES, QUEUE_STATUSES } from "./orderPresentation";

const deliveryTabLabels = { READY_FOR_DELIVERY: "Ready for Dispatch" };

export function OrderWorkspace({ deliveryView = false }: { deliveryView?: boolean }) {
  const categories = deliveryView ? DELIVERY_STATUSES : QUEUE_STATUSES;
  const orders = useOrders(undefined, categories);
  const [intent, setIntent] = useState<{ order: OrderDetails; action: OrderAction }>();
  const [draft, setDraft] = useState<{ id: string; value: string }>();
  const current = orders.details?.value;
  const mutations = useOrderMutations((missingId) => {
    if (missingId) orders.selectOrder((id) => id === missingId ? null : id);
    orders.refreshOrders();
  });
  const dialogOrder = intent && current?.id === intent.order.id ? current : undefined;
  const dialogAction = dialogOrder && availableOrderActions(dialogOrder, deliveryView, isOrderMockMode)
    .find((action) => action.label === intent?.action.label && !action.disabledReason);
  const feedback = mutations.feedback;
  const dialogError = feedback?.kind === "error" && feedback.orderId === intent?.order.id ? feedback.message : undefined;

  async function confirmAction(reason: string) {
    if (!dialogOrder || !dialogAction) return;
    const request = makeOrderActionRequest(dialogAction, dialogOrder.status, reason);
    const result = await mutations.run(dialogOrder, () => orderData.updateOrderStatus(dialogOrder.id, request), dialogAction.success);
    if (result === "success" || result === "missing") setIntent(undefined);
  }

  async function saveTracking(url: string) {
    if (!current) return;
    const message = url === current.pickMeTrackingUrl ? "Tracking link is unchanged." : "Tracking link saved.";
    const result = await mutations.run(current, () => orderData.updateTracking(current.id, { url }), message);
    if (result === "success") setDraft((value) => value?.id === current.id ? undefined : value);
  }

  function focusHeading(id: string) {
    requestAnimationFrame(() => document.getElementById(id)?.focus());
  }

  const filters = (
      <div className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full min-w-0 sm:min-w-56 sm:flex-1 sm:max-w-md">
            <label htmlFor="order-search" className="mb-1 block text-sm font-bold text-on-surface-variant">Search orders</label>
            <div className="relative">
              <span aria-hidden="true" className="material-symbols-outlined pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xl text-on-surface-variant">search</span>
              <input id="order-search" type="search" maxLength={100} value={orders.search}
                onChange={(event) => orders.setSearch(event.target.value)}
                placeholder="Order number or customer name"
                className="min-h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest py-2.5 pr-3 pl-10 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" />
            </div>
          </div>
          <button type="button" onClick={orders.refreshOrders}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-outline-variant bg-surface-container-lowest px-4 py-2.5 text-sm font-bold text-primary hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            <span aria-hidden="true" className="material-symbols-outlined text-xl">refresh</span> Refresh orders
          </button>
        </div>
        <OrderStatusTabs status={orders.status} counts={orders.counts} onSelect={orders.changeStatus}
          categories={categories} labels={deliveryView ? deliveryTabLabels : undefined} />
        {Object.values(orders.counts).includes(null) && (
          <p role="status" className="text-xs text-on-surface-variant">Some counts are unavailable. Refresh orders to try again.</p>
        )}
      </div>
  );

  return (
    <main className="flex min-h-screen min-w-0 flex-col gap-6 p-4 font-body text-on-surface sm:p-8 lg:gap-8 lg:p-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-headline text-3xl font-bold tracking-tight text-on-surface sm:text-4xl">
            {deliveryView ? "Order Delivery & PickMe Flash Dispatch" : "Standard Order Management"}
          </h1>
          <p className="mt-2 text-sm text-on-surface-variant">
            {deliveryView ? "Review orders ready for dispatch and follow orders already out for delivery."
              : "Review incoming orders and follow their progress through preparation and delivery."}
          </p>
        </div>
        {isOrderMockMode && <span className="rounded-full bg-secondary-container px-3 py-1 text-xs font-bold text-secondary">Demo Mode</span>}
      </header>
      {feedback && !dialogError && (
        <p role={feedback.kind === "error" ? "alert" : "status"}
          className={feedback.kind === "error" ? "rounded-lg bg-error-container p-3 text-sm text-error" : "rounded-lg bg-secondary-container p-3 text-sm text-secondary"}>
          {feedback.orderNumber} · {feedback.message}
        </p>
      )}
      <div className={orders.selectedId ? "hidden min-w-0 md:block" : "min-w-0"}>{filters}</div>
      <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className={orders.selectedId ? "hidden min-w-0 md:block" : "min-w-0"}>
          <OrderQueue data={orders.queue?.value} error={orders.queue?.error}
            searching={Boolean(orders.search.trim())} selectedId={orders.selectedId}
            emptyMessage={deliveryView
              ? orders.status === "READY_FOR_DELIVERY" ? "No orders are ready for dispatch." : "No dispatched orders."
              : undefined}
            onSelect={(id) => {
              orders.selectOrder(id);
              focusHeading("order-inspection-heading");
            }}
            onPage={(page) => {
              orders.changePage(page);
              focusHeading("order-queue-heading");
            }} onRetry={orders.refreshOrders} />
        </div>
        <div className={orders.selectedId ? "min-w-0" : "hidden min-w-0 md:block"}>
          <OrderInspection selectedId={orders.selectedId} order={orders.details?.value} error={orders.details?.error}
            deliveryView={deliveryView} interactions={{
              demoMode: isOrderMockMode,
              busy: mutations.busy,
              trackingDraft: draft?.id === current?.id ? draft?.value : undefined,
              onTrackingChange: (value) => { if (current) setDraft({ id: current.id, value }); },
              onTrackingSave: saveTracking,
              onAction: (action) => {
                if (!current || !isOrderMockMode || mutations.busy) return;
                mutations.clearFeedback();
                setIntent({ order: current, action });
              },
            }}
            onBack={() => {
              orders.selectOrder(null);
              requestAnimationFrame(() => {
                const card = document.getElementById(`order-card-${orders.selectedId}`);
                (card ?? document.getElementById("order-queue-heading"))?.focus();
              });
            }} onRetry={orders.retryDetails} />
        </div>
      </div>
      {intent && (
        <OrderActionDialog order={dialogOrder ?? intent.order} action={intent.action} busy={mutations.busy}
          blocked={!dialogAction} error={dialogError ?? (dialogOrder && !dialogAction ? "This action is no longer available for the current order." : undefined)}
          onClose={() => setIntent(undefined)} onConfirm={confirmAction} />
      )}
    </main>
  );
}
