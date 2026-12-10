export type PaymentStatus =
  | "PENDING"
  | "PAID"
  | "PARTIAL"
  | "FAILED"
  | "CANCELLED"
  | "REFUNDED";

export type PaymentMethod =
  | "CASH"
  | "BANK_TRANSFER"
  | "CARD"
  | "ONLINE";

export interface PayHereCheckoutPayload {
  sandbox: boolean;
  merchant_id: string;
  return_url: string;
  cancel_url: string;
  notify_url: string;
  order_id: string;
  items: string;
  amount: string;
  currency: string;
  hash: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  country: string;
  delivery_address: string;
  delivery_city: string;
  delivery_country: string;
  custom_1: string;
  custom_2: string;
}

export interface CreatePaymentSessionRequest {
  orderId: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  country?: string;
}

export interface ConfirmClientPaymentRequest {
  orderId: string;
  paymentId?: string;
}

export interface CreatePaymentSessionResponse {
  paymentId: string;
  orderId: string;
  orderNumber: string;
  paymentPayload: PayHereCheckoutPayload;
}

export interface PaymentRecordSummary {
  id: string;
  orderId: string;
  provider: string;
  payherePaymentId: string | null;
  amount: number;
  currency: string;
  method: string;
  status: PaymentStatus;
  statusCode: number | null;
  statusMessage: string | null;
  referenceNumber: string | null;
  paidAt: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CheckoutOrderItem {
  id: string;
  productId: string | null;
  itemName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export type CheckoutPaymentStage = "UNPAID" | "ADVANCE_PAID" | "FULLY_PAID";

export interface OrderPaymentStatusResponse {
  orderId: string;
  orderNumber: string;
  orderStatus: string;
  orderType: string;
  customDescription?: string | null;
  currency: string;
  subtotal: number;
  deliveryFee: number;
  discountAmount: number;
  totalAmount: number;
  paidAmount?: number;
  advanceAmount?: number;
  remainingAmount?: number;
  amountDue?: number;
  paymentStage?: CheckoutPaymentStage;
  canPay?: boolean;
  fullPaymentNotified?: boolean;
  fullPaymentNotifiedAt?: string | null;
  deliveryMethod: string;
  deliveryAddress: string | null;
  deliveryPhone: string | null;
  deliveryDate: string | null;
  customer: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    address: string | null;
  };
  items: CheckoutOrderItem[];
  paymentStatus: PaymentStatus;
  hasPaid: boolean;
  notifyUrlConfigured?: boolean;
  payment: PaymentRecordSummary | null;
  payments?: PaymentRecordSummary[];
}

export interface CustomerCheckoutOrderSummary {
  orderId: string;
  orderNumber: string;
  orderStatus: string;
  orderType: string;
  customDescription?: string | null;
  totalAmount: number;
  paidAmount?: number;
  advanceAmount?: number;
  remainingAmount?: number;
  amountDue?: number;
  paymentStage?: CheckoutPaymentStage;
  canPay?: boolean;
  fullPaymentNotified?: boolean;
  fullPaymentNotifiedAt?: string | null;
  currency: string;
  paymentStatus: PaymentStatus;
  hasPaid: boolean;
  itemCount: number;
}

export interface AdminPaymentOrderItem {
  id: string;
  itemName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface AdminPaymentRecord extends PaymentRecordSummary {
  method: PaymentMethod;
  order: {
    id: string;
    orderNumber: string;
    orderType: string;
    status: string;
    deliveryMethod: string;
    subtotal: number;
    deliveryFee: number;
    discountAmount: number;
    totalAmount: number;
    customer: {
      id: string;
      name: string;
      email: string | null;
      phone: string | null;
    };
    items: AdminPaymentOrderItem[];
  };
}

export interface AdminPaymentSummary {
  totalPayments: number;
  paidCount: number;
  pendingCount: number;
  failedCount: number;
  cancelledCount: number;
  refundedCount: number;
  partialCount: number;
  totalPaidAmount: number;
  totalPendingAmount: number;
}

export interface AdminPaymentsQuery {
  status?: PaymentStatus | "ALL";
  method?: PaymentMethod | "ALL";
  q?: string;
  page?: number;
  pageSize?: number;
}

export interface AdminPaymentsResponse {
  items: AdminPaymentRecord[];
  summary: AdminPaymentSummary;
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
}

export interface PayHereGlobal {
  startPayment: (payment: PayHereCheckoutPayload) => void;
  onCompleted?: (orderId: string) => void;
  onDismissed?: () => void;
  onError?: (error: string) => void;
}

declare global {
  interface Window {
    payhere?: PayHereGlobal;
  }
}
