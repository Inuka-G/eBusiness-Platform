import { Prisma } from "@prisma/client";
import type { Request, Response } from "express";
import {
  createProduct,
  createProductsIfMissing,
  deleteProductById,
  findAvailableProductByIdOrSlug,
  listAllProductsForAdmin,
  listAvailableProducts,
  updateProductById,
  type ProductCreateInput,
  type ProductUpdateInput,
} from "../models/product.model.js";

function toSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function isValidImageUrl(url: string): boolean {
  if (url.startsWith("/")) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function parseNonNegativeNumber(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }
  return null;
}

export function validateCreateProductPayload(body: unknown): {
  data?: ProductCreateInput;
  error?: string;
} {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Invalid request payload" };
  }

  const record = body as Record<string, unknown>;
  const name = typeof record.name === "string" ? record.name.trim() : "";
  if (!name) return { error: "Product name is required" };

  const category =
    typeof record.category === "string" ? record.category.trim() : "";
  if (!category) return { error: "Category is required" };

  const rawSlug =
    typeof record.slug === "string" && record.slug.trim()
      ? record.slug
      : name;
  const slug = toSlug(rawSlug);
  if (!slug) return { error: "A valid product slug could not be generated" };

  const sellingPrice = parseNonNegativeNumber(record.sellingPrice);
  if (sellingPrice === null) {
    return { error: "Selling price must be a non-negative number" };
  }

  let estimatedCost = 0;
  if (record.estimatedCost !== undefined && record.estimatedCost !== "") {
    const parsedCost = parseNonNegativeNumber(record.estimatedCost);
    if (parsedCost === null) {
      return { error: "Estimated cost must be a non-negative number" };
    }
    estimatedCost = parsedCost;
  }

  const unit =
    typeof record.unit === "string" && record.unit.trim()
      ? record.unit.trim()
      : "unit";

  let description: string | null = null;
  if (record.description !== undefined && record.description !== null) {
    if (typeof record.description !== "string") {
      return { error: "Description must be a string" };
    }
    description = record.description.trim() || null;
  }

  let imageUrl: string | null = null;
  if (record.imageUrl !== undefined && record.imageUrl !== null) {
    if (typeof record.imageUrl !== "string") {
      return { error: "Image URL must be a string" };
    }
    const trimmed = record.imageUrl.trim();
    if (trimmed) {
      if (!isValidImageUrl(trimmed)) {
        return {
          error:
            "Image URL must be a relative path (/) or an http(s) URL",
        };
      }
      imageUrl = trimmed;
    }
  }

  if (
    record.isAvailable !== undefined &&
    typeof record.isAvailable !== "boolean"
  ) {
    return { error: "isAvailable must be a boolean" };
  }
  if (
    record.isCustomizable !== undefined &&
    typeof record.isCustomizable !== "boolean"
  ) {
    return { error: "isCustomizable must be a boolean" };
  }

  return {
    data: {
      name,
      slug,
      description,
      category,
      unit,
      sellingPrice,
      estimatedCost,
      imageUrl,
      isAvailable: record.isAvailable ?? true,
      isCustomizable: record.isCustomizable ?? false,
    },
  };
}

export function validateUpdateProductPayload(body: unknown): {
  data?: ProductUpdateInput;
  error?: string;
} {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Invalid request payload" };
  }

  const record = body as Record<string, unknown>;
  const data: ProductUpdateInput = {};

  if (record.name !== undefined) {
    if (typeof record.name !== "string" || !record.name.trim()) {
      return { error: "Product name cannot be empty" };
    }
    data.name = record.name.trim();
  }

  if (record.slug !== undefined) {
    if (typeof record.slug !== "string" || !toSlug(record.slug)) {
      return { error: "Slug must be a valid non-empty string" };
    }
    data.slug = toSlug(record.slug);
  }

  if (record.category !== undefined) {
    if (typeof record.category !== "string" || !record.category.trim()) {
      return { error: "Category cannot be empty" };
    }
    data.category = record.category.trim();
  }

  if (record.unit !== undefined) {
    if (typeof record.unit !== "string" || !record.unit.trim()) {
      return { error: "Unit cannot be empty" };
    }
    data.unit = record.unit.trim();
  }

  if (record.description !== undefined) {
    if (record.description === null) {
      data.description = null;
    } else if (typeof record.description === "string") {
      data.description = record.description.trim() || null;
    } else {
      return { error: "Description must be a string or null" };
    }
  }

  if (record.sellingPrice !== undefined) {
    const parsed = parseNonNegativeNumber(record.sellingPrice);
    if (parsed === null) {
      return { error: "Selling price must be a non-negative number" };
    }
    data.sellingPrice = parsed;
  }

  if (record.estimatedCost !== undefined) {
    const parsed = parseNonNegativeNumber(record.estimatedCost);
    if (parsed === null) {
      return { error: "Estimated cost must be a non-negative number" };
    }
    data.estimatedCost = parsed;
  }

  if (record.imageUrl !== undefined) {
    if (record.imageUrl === null || record.imageUrl === "") {
      data.imageUrl = null;
    } else if (typeof record.imageUrl === "string") {
      const trimmed = record.imageUrl.trim();
      if (!isValidImageUrl(trimmed)) {
        return {
          error:
            "Image URL must be a relative path (/) or an http(s) URL",
        };
      }
      data.imageUrl = trimmed;
    } else {
      return { error: "Image URL must be a string or null" };
    }
  }

  if (record.isAvailable !== undefined) {
    if (typeof record.isAvailable !== "boolean") {
      return { error: "isAvailable must be a boolean" };
    }
    data.isAvailable = record.isAvailable;
  }

  if (record.isCustomizable !== undefined) {
    if (typeof record.isCustomizable !== "boolean") {
      return { error: "isCustomizable must be a boolean" };
    }
    data.isCustomizable = record.isCustomizable;
  }

  if (Object.keys(data).length === 0) {
    return { error: "At least one product field must be provided" };
  }

  return { data };
}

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

export const getProductById = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const id = typeof req.params.id === "string" ? req.params.id.trim() : "";
  if (!id) {
    res.status(400).json({ success: false, message: "Product ID is required" });
    return;
  }

  try {
    const product = await findAvailableProductByIdOrSlug(id);
    if (!product) {
      res.status(404).json({ success: false, message: "Product not found" });
      return;
    }
    res.status(200).json({ success: true, data: product });
  } catch (error) {
    console.error("Failed to load product:", error);
    res.status(500).json({
      success: false,
      message: "Could not load product details. Please try again.",
    });
  }
};

export const getAdminProducts = async (
  _req: Request,
  res: Response,
): Promise<void> => {
  try {
    const products = await listAllProductsForAdmin();
    res.status(200).json({ success: true, data: products });
  } catch (error) {
    console.error("Failed to load admin products:", error);
    res.status(500).json({
      success: false,
      message: "Could not load products. Please try again.",
    });
  }
};

export const createProductHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const validation = validateCreateProductPayload(req.body);
  if (validation.error || !validation.data) {
    res
      .status(400)
      .json({ success: false, message: validation.error ?? "Invalid input" });
    return;
  }

  try {
    const product = await createProduct(validation.data);
    res.status(201).json({ success: true, data: product });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      res.status(409).json({
        success: false,
        message: "A product with this slug already exists",
      });
      return;
    }
    console.error("Failed to create product:", error);
    res.status(500).json({
      success: false,
      message: "Could not create product. Please try again.",
    });
  }
};

export const importCatalogueProductsHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const body = req.body as { products?: unknown } | null;
  if (!body || !Array.isArray(body.products) || body.products.length === 0 || body.products.length > 100) {
    res.status(400).json({ success: false, message: "Provide between 1 and 100 catalogue products." });
    return;
  }

  const products: ProductCreateInput[] = [];
  for (const [index, item] of body.products.entries()) {
    const validation = validateCreateProductPayload(item);
    if (!validation.data || validation.error) {
      res.status(400).json({
        success: false,
        message: `Catalogue item ${index + 1}: ${validation.error ?? "Invalid product."}`,
      });
      return;
    }
    products.push(validation.data);
  }

  try {
    const created = await createProductsIfMissing(products);
    res.status(200).json({ success: true, data: { created, submitted: products.length } });
  } catch (error) {
    console.error("Failed to import starter catalogue:", error);
    res.status(500).json({ success: false, message: "Could not import the catalogue. Please try again." });
  }
};

export const updateProductHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const id = typeof req.params.id === "string" ? req.params.id.trim() : "";
  if (!id) {
    res.status(400).json({ success: false, message: "Product ID is required" });
    return;
  }

  const validation = validateUpdateProductPayload(req.body);
  if (validation.error || !validation.data) {
    res
      .status(400)
      .json({ success: false, message: validation.error ?? "Invalid input" });
    return;
  }

  try {
    const product = await updateProductById(id, validation.data);
    res.status(200).json({ success: true, data: product });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        res.status(404).json({ success: false, message: "Product not found" });
        return;
      }
      if (error.code === "P2002") {
        res.status(409).json({
          success: false,
          message: "A product with this slug already exists",
        });
        return;
      }
    }
    console.error("Failed to update product:", error);
    res.status(500).json({
      success: false,
      message: "Could not update product. Please try again.",
    });
  }
};

export const deleteProductHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const id = typeof req.params.id === "string" ? req.params.id.trim() : "";
  if (!id) {
    res.status(400).json({ success: false, message: "Product ID is required" });
    return;
  }

  try {
    const result = await deleteProductById(id);
    if (result.status === "NOT_FOUND") {
      res.status(404).json({ success: false, message: "Product not found" });
      return;
    }
    if (result.status === "HAS_ORDERS") {
      res.status(409).json({
        success: false,
        message:
          "This product is linked to existing orders. Mark it as unavailable instead of deleting.",
      });
      return;
    }
    res.status(200).json({
      success: true,
      data: { id, deleted: true },
    });
  } catch (error) {
    console.error("Failed to delete product:", error);
    res.status(500).json({
      success: false,
      message: "Could not delete product. Please try again.",
    });
  }
};
