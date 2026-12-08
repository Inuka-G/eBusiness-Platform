export type StandardDeliveryArea =
  | "Dalugama"
  | "Kelaniya"
  | "Kiribathgoda"
  | "Makola"
  | "Kadawatha";

export type StandardDeliveryMethod =
  | "PICKME_FLASH"
  | "OWNER_DELIVERY"
  | "PICKUP";

export type StandardPaymentMethod = "ONLINE" | "BANK_TRANSFER" | "CASH";

export interface CreateStandardOrderPayload {
  items: { productId: string; quantity: number }[];
  deliveryArea: StandardDeliveryArea;
  deliveryAddress: string;
  deliveryPhone: string;
  deliveryDate: string;
  deliveryMethod: StandardDeliveryMethod;
  deliveryNotes?: string;
  paymentMethod: StandardPaymentMethod;
}

export interface CreateStandardOrderResponse {
  id: string;
  orderNumber: string;
  status: "PENDING_REVIEW";
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  createdAt: string;
  paymentMethod: StandardPaymentMethod;
}

export type OrderStatus =
  | "PENDING_REVIEW"
  | "QUOTED"
  | "CONFIRMED"
  | "IN_PREPARATION"
  | "READY_FOR_DELIVERY"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export interface OrderPaymentRecord {
  status: string;
  amount: string;
  method: string;
  paidAt: string | null;
}

export interface OrderSummary {
  id: string;
  orderNumber: string;
  orderType: "STANDARD" | "CUSTOM";
  status: OrderStatus;
  customer: { name: string };
  requestedDate: string | null;
  deliveryDate: string | null;
  deliveryMethod: string;
  totalAmount: string;
  createdAt: string;
  paymentRecords: OrderPaymentRecord[];
}

export interface OrderListResponse {
  items: OrderSummary[];
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
}

export interface OrderDetail extends OrderSummary {
  pickMeTrackingUrl: string | null;
  customer: { name: string; email: string | null; phone: string | null };
  deliveryAddress: string | null;
  deliveryPhone: string | null;
  deliveryNotes: string | null;
  customerNotes: string | null;
  ownerNotes: string | null;
  subtotal: string;
  discountAmount: string;
  deliveryFee: string;
  confirmedAt: string | null;
  preparedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  updatedAt: string;
  items: {
    id: string;
    itemName: string;
    quantity: number;
    unitPrice: string;
    subtotal: string;
    notes: string | null;
  }[];
  statusHistory: {
    id: string;
    status: OrderStatus;
    note: string | null;
    createdAt: string;
    changedById: string | null;
  }[];
}
