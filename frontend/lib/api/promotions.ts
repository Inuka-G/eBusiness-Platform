import { apiRequest } from "@/lib/api/client";
import type { Promotion, PromotionPayload } from "@/types/promotion";

export const getActivePromotions = (): Promise<Promotion[]> =>
  apiRequest<Promotion[]>("/promotions", { method: "GET", skipAuth: true });

export const getAdminPromotions = (): Promise<Promotion[]> =>
  apiRequest<Promotion[]>("/promotions/admin");

export const createPromotion = (payload: PromotionPayload): Promise<Promotion> =>
  apiRequest<Promotion>("/promotions", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const updatePromotion = (
  id: string,
  payload: PromotionPayload,
): Promise<Promotion> =>
  apiRequest<Promotion>(`/promotions/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
