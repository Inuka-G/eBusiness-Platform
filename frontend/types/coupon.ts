export interface Coupon {
  id: string;
  code: string;
  title: string;
  description: string | null;
  discountPercentage: number;
  minOrderAmount: number | null;
  startDate: string;
  endDate: string;
  isActive: boolean;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CouponPayload {
  code: string;
  title: string;
  description: string | null;
  discountPercentage: number;
  minOrderAmount: number | null;
  startDate: string;
  endDate: string;
  isActive: boolean;
}

export interface CouponValidationResult {
  coupon: {
    id: string;
    code: string;
    title: string;
    discountPercentage: number;
    minOrderAmount: number | null;
  };
  subtotal: number;
  discountAmount: number;
  discountedSubtotal: number;
}

export interface ApplyCouponToOrderResult {
  orderId: string;
  orderNumber: string;
  coupon: {
    id: string;
    code: string;
    title: string;
    discountPercentage: number;
  };
  subtotal: number;
  discountAmount: number;
  deliveryFee: number;
  totalAmount: number;
}
