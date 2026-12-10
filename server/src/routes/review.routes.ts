import { Router } from "express";
import { getGoogleReviewsHandler } from "../controllers/review.controller.js";

const router = Router();

router.get("/google", getGoogleReviewsHandler);

export default router;
