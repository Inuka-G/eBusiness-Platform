export type PromotionDiscountType = "PERCENTAGE" | "FIXED";
export type PromotionOfferType = "DISCOUNT" | "BUY_ONE_GET_ONE" | "FREE_DELIVERY" | "CUSTOM";

export interface Promotion {
  id: string;
  title: string;
  offerType: PromotionOfferType;
  code: string | null;
  description: string | null;
  discountType: PromotionDiscountType;
  discountValue: number;
  minOrderAmount: number | null;
  startDate: string;
  endDate: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PromotionPayload {
  title: string;
  offerType: PromotionOfferType;
  code: string | null;
  description: string | null;
  discountType: PromotionDiscountType;
  discountValue: number;
  minOrderAmount: number | null;
  startDate: string;
  endDate: string;
  isActive: boolean;
}
