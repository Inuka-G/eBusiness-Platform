import { apiRequest } from "@/lib/api/client";
import type { GoogleReviewsSummary } from "@/types/review";

export const getGoogleReviews = (): Promise<GoogleReviewsSummary> =>
  apiRequest<GoogleReviewsSummary>("/reviews/google", {
    method: "GET",
    skipAuth: true,
  });
