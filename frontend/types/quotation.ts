export type QuotationStatus = "DRAFT" | "SENT" | "ACCEPTED" | "REJECTED" | "EXPIRED";
export type CustomOrderStatus =
  | "PENDING_REVIEW"
  | "QUOTED"
  | "CONFIRMED"
  | "IN_PREPARATION"
  | "READY_FOR_DELIVERY"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export interface IngredientOption {
  id: string;
  name: string;
  unit: string;
  currentStock: number;
  reservedStock: number;
  reorderLevel: number;
  currentUnitPrice: number;
}

export interface QuotationIngredient {
  id: string;
  ingredientId: string;
  quantity: number;
  unit: string;
  unitPriceSnapshot: number;
  lineCost: number;
  ingredient: Pick<IngredientOption, "id" | "name" | "unit" | "currentStock">;
}

export interface Quotation {
  id: string;
  quotationNumber: string;
  status: QuotationStatus;
  ingredientsCost: number;
  additionalExpenses: number;
  labourCost: number;
  profitMarginPercent: number;
  profitMarginAmount: number;
  deliveryFee: number;
  totalQuotedPrice: number;
  advancePayment: number;
  validUntil: string | null;
  notes: string | null;
  sentAt: string | null;
  respondedAt: string | null;
  updatedAt: string;
  ingredients: QuotationIngredient[];
}

export type CustomOrderPaymentStage = "UNPAID" | "ADVANCE_PAID" | "FULLY_PAID";

export interface CustomOrderPaymentRecord {
  id: string;
  amount: number;
  status: string;
  method: string;
  provider: string;
  payherePaymentId: string | null;
  referenceNumber: string | null;
  paidAt: string | null;
  notes: string | null;
  createdAt: string;
}

export interface CustomOrderPaymentSummary {
  totalAmount: number;
  advanceAmount: number;
  paidAmount: number;
  remainingAmount: number;
  paymentStage: CustomOrderPaymentStage;
  fullPaymentNotified: boolean;
  fullPaymentNotifiedAt: string | null;
  payments: CustomOrderPaymentRecord[];
}

export interface CustomOrder {
  id: string;
  orderNumber: string;
  status: CustomOrderStatus;
  customDescription: string;
  occasion: string | null;
  servingSize: string | null;
  flavorPreferences: string | null;
  referenceImageUrl: string | null;
  requestedDate: string;
  customerNotes: string | null;
  deliveryMethod: "PICKME_FLASH" | "OWNER_DELIVERY" | "PICKUP";
  deliveryAddress: string | null;
  deliveryPhone: string | null;
  createdAt: string;
  customer: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
  };
  quotation: Quotation | null;
  paymentSummary?: CustomOrderPaymentSummary;
}

export interface CustomOrderRequestPayload {
  description: string;
  quantity: number;
  requestedDate: string;
  occasion?: string;
  flavorPreferences?: string;
  specialRequirements?: string;
  referenceImageUrl?: string;
  deliveryMethod: "PICKME_FLASH" | "OWNER_DELIVERY" | "PICKUP";
  deliveryAddress?: string;
  deliveryPhone?: string;
}

export interface SaveQuotationPayload {
  ingredients: Array<{ ingredientId: string; quantity: number }>;
  labourCost: number;
  additionalExpenses: number;
  deliveryFee: number;
  profitMarginPercent: number;
  validUntil?: string;
  notes?: string;
}
