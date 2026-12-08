import { Router } from "express";
import express from "express";
import {
  createProductHandler,
  deleteProductHandler,
  getAdminProducts,
  getAvailableProducts,
  getProductById,
  importCatalogueProductsHandler,
  updateProductHandler,
} from "../controllers/product.controller.js";
import { uploadProductImageHandler } from "../controllers/productImage.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/rbac.middleware.js";

const router = Router();

// Owner-only product management routes (must precede /:id)
router.get("/admin", authenticate, requireRole("OWNER"), getAdminProducts);
router.post("/import-catalogue", authenticate, requireRole("OWNER"), importCatalogueProductsHandler);
router.post(
  "/images",
  authenticate,
  requireRole("OWNER"),
  express.raw({ type: ["image/jpeg", "image/png", "image/webp", "image/gif"], limit: "5mb" }),
  uploadProductImageHandler,
);
router.post("/", authenticate, requireRole("OWNER"), createProductHandler);
router.patch("/:id", authenticate, requireRole("OWNER"), updateProductHandler);
router.delete("/:id", authenticate, requireRole("OWNER"), deleteProductHandler);

// Public product catalogue routes
router.get("/", getAvailableProducts);
router.get("/:id", getProductById);

export default router;
