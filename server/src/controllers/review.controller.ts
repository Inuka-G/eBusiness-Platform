import type { Request, Response } from "express";
import { getGoogleReviews } from "../services/review.service.js";

export function createReviewController(
  fetchGoogleReviews: typeof getGoogleReviews = getGoogleReviews,
) {
  return {
    getGoogleReviewsHandler: async (_req: Request, res: Response) => {
      const summary = await fetchGoogleReviews();
      res.status(200).json({
        success: true,
        data: summary,
      });
    },
  };
}

const defaultController = createReviewController();

export const getGoogleReviewsHandler =
  defaultController.getGoogleReviewsHandler;
