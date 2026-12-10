import type { OrderDetails } from "@/types/order";

type OrderNotification = Pick<OrderDetails, "orderNumber" | "status">;
type QuotationNotification = { quotationNumber: string; total: string };

export function orderUpdateMessage(order: OrderNotification): string | null {
  const reference = `Your Hasi’s Home Made order ${order.orderNumber}`;
  switch (order.status) {
    case "CONFIRMED":
      return `${reference} is confirmed.`;
    case "IN_PREPARATION":
      return `${reference} is being prepared.`;
    case "READY_FOR_DELIVERY":
      return `${reference} is ready.`;
    case "OUT_FOR_DELIVERY":
      return `${reference} is on its way.`;
    case "DELIVERED":
      return `${reference} has been delivered.`;
    case "CANCELLED":
      return `${reference} has been cancelled. Please reply if you have any questions.`;
    default:
      return null;
  }
}

export function trackingMessage(orderNumber: string, trackingUrl: string): string {
  return `Your Hasi’s Home Made order ${orderNumber} is on its way. Track your PickMe Flash delivery: ${trackingUrl}`;
}

export function quotationMessage({ quotationNumber, total }: QuotationNotification): string {
  return `Your Hasi’s Home Made quotation ${quotationNumber} is ready. The quoted total is ${total}. Please review the quotation in your account.`;
}

export function whatsappDraftHref(phone: string | null, message: string): string | null {
  if (!phone?.trim() || !message.trim()) return null;
  const formatted = phone.trim().replace(/[ ().-]/g, "");
  const international = /^0[1-9]\d{8}$/.test(formatted)
    ? `94${formatted.slice(1)}`
    : formatted.replace(/^\+/, "");
  if (!/^[1-9]\d{7,14}$/.test(international)) return null;
  return `https://wa.me/${international}?text=${encodeURIComponent(message)}`;
}
