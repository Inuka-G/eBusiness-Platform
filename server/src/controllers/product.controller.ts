import type { Request, Response } from "express";
import { listAvailableProducts } from "../models/product.model.js";

export const getAvailableProducts = async (
  _req: Request,
  res: Response,
): Promise<void> => {
  try {
    const products = await listAvailableProducts();
    res.status(200).json({ success: true, data: products });
  } catch (error) {
    console.error("Failed to load available products:", error);
    res.status(500).json({
      success: false,
      message: "Could not load products. Please try again.",
    });
  }
};
