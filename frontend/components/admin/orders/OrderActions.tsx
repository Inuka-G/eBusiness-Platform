import { getDemoOrderPolicy } from "@/lib/api/orders.mock";
import type { OrderDetails, OrderStatus, OrderStatusActionRequest } from "@/types/order";

export type OrderAction = {
  label: string;
  success: string;
  disabledReason?: string;
} & (
  | { action: "confirm" | "reject" | "cancel" }
  | { action: "advance"; targetStatus: OrderStatus }
);

export function availableOrderActions(order: OrderDetails, deliveryView: boolean, demoMode: boolean): OrderAction[] {
  const { status, deliveryMethod, orderType } = order;
  const policy = getDemoOrderPolicy(order);
  if (deliveryView && status !== "READY_FOR_DELIVERY" && status !== "OUT_FOR_DELIVERY") return [];
  if (status === "PENDING_REVIEW" && orderType === "STANDARD") {
    return [
      { action: "confirm", label: "Confirm Order", success: "Order confirmed.",
        disabledReason: demoMode && !policy.confirmationEligible ? "This demo order is not eligible for confirmation." : undefined },
      { action: "reject", label: "Reject Order", success: "Order rejected." },
    ];
  }
  const actions: OrderAction[] = [];
  const next = policy.nextStatus;
  const pickup = status === "READY_FOR_DELIVERY" && deliveryMethod === "PICKUP";
  if (next && (demoMode || !pickup)) {
    const label = next === "IN_PREPARATION" ? "Start Preparation"
      : next === "READY_FOR_DELIVERY" ? "Mark Ready"
        : next === "OUT_FOR_DELIVERY" ? "Dispatch Order" : pickup ? "Complete Pickup" : "Mark Delivered";
    const success = next === "IN_PREPARATION" ? "Preparation started."
      : next === "READY_FOR_DELIVERY" ? "Order marked ready."
        : next === "OUT_FOR_DELIVERY" ? "Order dispatched." : pickup ? "Pickup completed." : "Order marked delivered.";
    actions.push({
      action: "advance", targetStatus: next, label, success,
      disabledReason: demoMode && policy.dispatchNeedsLink ? "Save a demo PickMe tracking link before dispatch." : undefined,
    });
  }
  if (policy.canCancel) actions.push({ action: "cancel", label: "Cancel Order", success: "Order cancelled." });
  return demoMode && !policy.hasCustomHandoff
    ? actions.map((action) => ({ ...action, disabledReason: "The demo custom-order handoff is unavailable." }))
    : actions;
}

export function makeOrderActionRequest(action: OrderAction, expectedStatus: OrderStatus, reason: string): OrderStatusActionRequest {
  if (action.action === "advance") return { action: "advance", targetStatus: action.targetStatus, expectedStatus };
  if (action.action === "confirm") return { action: "confirm", expectedStatus };
  return { action: action.action, expectedStatus, reason };
}

export function OrderActions({ order, deliveryView, demoMode, busy, onAction }: {
  order: OrderDetails;
  deliveryView: boolean;
  demoMode: boolean;
  busy: boolean;
  onAction?: (action: OrderAction) => void;
}) {
  const actions = availableOrderActions(order, deliveryView, demoMode);
  return (
    <section className="border-t border-outline-variant/40 pt-4">
      <h3 className="mb-3 font-headline text-2xl font-bold text-on-surface">{deliveryView ? "Delivery actions" : "Order actions"}</h3>
      {actions.length === 0 ? <p className="text-sm text-on-surface-variant">No actions are available for this order.</p> : (
        <>
          {!demoMode && <p className="text-sm text-on-surface-variant">Live order updates are unavailable. Try actions in development Demo Mode.</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {actions.map((action) => {
              const destructive = action.action === "reject" || action.action === "cancel";
              const hintId = `order-action-${action.action}-hint`;
              return (
                <div key={action.action}>
                  <button type="button" disabled={!demoMode || busy || Boolean(action.disabledReason)}
                    aria-describedby={action.disabledReason ? hintId : undefined}
                    onClick={() => onAction?.(action)}
                    className={`min-h-11 rounded-full px-4 py-2.5 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 ${
                      destructive ? "border border-outline-variant bg-surface-container-lowest text-error" : "bg-primary text-white enabled:hover:bg-primary-container"
                    }`}>{action.label}</button>
                  {action.disabledReason && <p id={hintId} className="mt-1 text-xs text-on-surface-variant">{action.disabledReason}</p>}
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
