import type { OrderStatus } from "@prisma/client";
import type { createWhatsAppNotifier, WhatsAppNotification } from "./whatsapp.service.js";

type SavedOrderStatusChange = {
  orderId: string;
  previousStatus: OrderStatus;
  status: OrderStatus;
  phoneNumber: string;
  optedIn: boolean;
};

export function createOrderStatusNotifier(notify: ReturnType<typeof createWhatsAppNotifier>) {
  return function notifySavedOrderStatusChange(change: SavedOrderStatusChange) {
    if (change.previousStatus === change.status) return;

    const recipient = {
      orderId: change.orderId,
      phoneNumber: change.phoneNumber,
      optedIn: change.optedIn,
    };
    let notification: WhatsAppNotification;

    switch (change.status) {
      case "CONFIRMED":
        notification = { ...recipient, kind: "order_confirmed" };
        break;
      case "CANCELLED":
        notification = { ...recipient, kind: "order_cancelled" };
        break;
      case "IN_PREPARATION":
      case "READY_FOR_DELIVERY":
      case "OUT_FOR_DELIVERY":
      case "DELIVERED":
        notification = { ...recipient, kind: "order_status", status: change.status };
        break;
      case "PENDING_REVIEW":
      case "QUOTED":
        return;
    }

    return notify(notification);
  };
}
