import { Router } from "express";
import { getAvailableProducts } from "../controllers/product.controller.js";

const router = Router();

router.get("/", getAvailableProducts);

export default router;
