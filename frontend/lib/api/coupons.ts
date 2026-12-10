import { apiRequest } from "@/lib/api/client";
import type {
  ApplyCouponToOrderResult,
  Coupon,
  CouponPayload,
  CouponValidationResult,
} from "@/types/coupon";

export const getAdminCoupons = (): Promise<Coupon[]> =>
  apiRequest<Coupon[]>("/coupons/admin");

export const createCoupon = (payload: CouponPayload): Promise<Coupon> =>
  apiRequest<Coupon>("/coupons", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const updateCoupon = (
  id: string,
  payload: CouponPayload,
): Promise<Coupon> =>
  apiRequest<Coupon>(`/coupons/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });

export const deleteCoupon = (id: string): Promise<{ id: string }> =>
  apiRequest<{ id: string }>(`/coupons/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });

export const validateCoupon = (
  code: string,
  subtotal: number,
): Promise<CouponValidationResult> =>
  apiRequest<CouponValidationResult>("/coupons/validate", {
    method: "POST",
    skipAuth: true,
    body: JSON.stringify({ code, subtotal }),
  });

export const applyCouponToOrder = (
  orderId: string,
  code: string,
): Promise<ApplyCouponToOrderResult> =>
  apiRequest<ApplyCouponToOrderResult>(
    `/coupons/apply/${encodeURIComponent(orderId)}`,
    {
      method: "POST",
      body: JSON.stringify({ code }),
    },
  );

export const removeCouponFromOrder = (
  orderId: string,
): Promise<{
  orderId: string;
  orderNumber: string;
  subtotal: number;
  discountAmount: number;
  deliveryFee: number;
  totalAmount: number;
}> =>
  apiRequest(`/coupons/apply/${encodeURIComponent(orderId)}`, {
    method: "DELETE",
  });
