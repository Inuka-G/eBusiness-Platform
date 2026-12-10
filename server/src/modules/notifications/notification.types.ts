export type NotificationType =
  | "ORDER_RECEIVED"
  | "ORDER_CONFIRMED"
  | "ORDER_CANCELLED"
  | "ORDER_STATUS_UPDATED"
  | "QUOTATION_SENT"
  | "TRACKING_LINK_ADDED";

export interface NotificationInput {
  type: NotificationType;
  recipientEmail: string;
  customerName: string;
  subject: string;
  message: string;
  actionUrl?: string;
}

export interface PushNotificationInput {
  token: string;
  title: string;
  body: string;
  data?: Record<string, string>;
}
