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
