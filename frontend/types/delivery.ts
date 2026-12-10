import type { DeliveryMethod, OrderStatus } from "@/types/order";

export type DeliveryFilterStatus = "ALL" | "PENDING" | "DELIVERED";

export interface PaidDeliveryOrder {
  id: string;
  orderNumber: string;
  orderType: string;
  customDescription?: string | null;
  status: OrderStatus;
  deliveryMethod: DeliveryMethod;
  deliveryAddress: string | null;
  deliveryPhone: string | null;
  deliveryDate: string | null;
  requestedDate: string | null;
  deliveryNotes: string | null;
  pickMeTrackingUrl: string | null;
  confirmedAt: string | null;
  preparedAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
  subtotal: number;
  deliveryFee: number;
  discountAmount: number;
  totalAmount: number;
  customer: {
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    address: string | null;
  };
  items: {
    id: string;
    itemName: string;
    quantity: number;
    unitPrice: number;
    subtotal: number;
    notes: string | null;
  }[];
  paidPayment: {
    id: string;
    amount: number;
    method: string;
    provider: string;
    payherePaymentId: string | null;
    referenceNumber: string | null;
    paidAt: string | null;
  } | null;
}

export interface PaidDeliverySummary {
  totalPaidOrders: number;
  pendingDeliveryCount: number;
  completedDeliveryCount: number;
  pickMeCount: number;
  ownerDeliveryCount: number;
  pickupCount: number;
}

export interface PaidDeliveryOrdersQuery {
  deliveryStatus?: DeliveryFilterStatus;
  deliveryMethod?: DeliveryMethod | "ALL";
  q?: string;
  page?: number;
  pageSize?: number;
}

export interface PaidDeliveryOrdersResponse {
  items: PaidDeliveryOrder[];
  summary: PaidDeliverySummary;
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
}

export interface ConfirmDeliveredResponse {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  deliveredAt: string;
  alreadyDelivered: boolean;
}
