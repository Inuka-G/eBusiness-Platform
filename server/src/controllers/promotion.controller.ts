import { Prisma, type DiscountType, type PromotionOfferType } from "@prisma/client";
import type { Request, Response } from "express";
import {
  createPromotion,
  listActivePromotions,
  listPromotionsForAdmin,
  updatePromotion,
  type PromotionInput,
} from "../models/promotion.model.js";

const parseAmount = (value: unknown, allowEmpty = false): number | null => {
  if ((value === null || value === "") && allowEmpty) return null;
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && !value.trim()) return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
};

export function validatePromotionPayload(body: unknown): {
  data?: PromotionInput;
  error?: string;
} {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Invalid promotion payload" };
  }

  const record = body as Record<string, unknown>;
  const title = typeof record.title === "string" ? record.title.trim() : "";
  if (!title || title.length > 100) {
    return { error: "Title is required and must be at most 100 characters" };
  }

  const description = record.description === undefined || record.description === null
    ? null
    : typeof record.description === "string" ? record.description.trim() || null : undefined;
  if (description === undefined || (description !== null && description.length > 500)) {
    return { error: "Description must be at most 500 characters" };
  }

  const codeValue = record.code === undefined || record.code === null ? "" : record.code;
  if (typeof codeValue !== "string") return { error: "Offer code must be text" };
  const code = codeValue.trim().toUpperCase() || null;
  if (code && (code.length > 32 || !/^[A-Z0-9-]+$/.test(code))) {
    return { error: "Offer code must contain only letters, numbers, or hyphens (max 32 characters)" };
  }

  const offerType = record.offerType;
  if (!["DISCOUNT", "BUY_ONE_GET_ONE", "FREE_DELIVERY", "CUSTOM"].includes(String(offerType))) {
    return { error: "Choose a valid offer type" };
  }

  let discountType: DiscountType = "FIXED";
  let discountValue = 0;
  if (offerType === "DISCOUNT") {
    if (record.discountType !== "PERCENTAGE" && record.discountType !== "FIXED") {
      return { error: "Discount type must be percentage or fixed amount" };
    }
    discountType = record.discountType;
    const parsedDiscount = parseAmount(record.discountValue);
    if (parsedDiscount === null || parsedDiscount <= 0 || (discountType === "PERCENTAGE" && parsedDiscount > 100)) {
      return { error: discountType === "PERCENTAGE"
        ? "Percentage discount must be between 0 and 100"
        : "Discount amount must be greater than 0" };
    }
    discountValue = parsedDiscount;
  }

  const minOrderAmount = parseAmount(record.minOrderAmount, true);
  if (minOrderAmount === null && record.minOrderAmount !== undefined && record.minOrderAmount !== null && record.minOrderAmount !== "") {
    return { error: "Minimum order must be a non-negative amount" };
  }
  if (minOrderAmount !== null && minOrderAmount < 0) {
    return { error: "Minimum order must be a non-negative amount" };
  }

  const startInput = typeof record.startDate === "string" ? record.startDate : "";
  const endInput = typeof record.endDate === "string" ? record.endDate : "";
  const startDate = /^\d{4}-\d{2}-\d{2}$/.test(startInput)
    ? new Date(`${startInput}T00:00:00+05:30`)
    : new Date(startInput || Number.NaN);
  const endDate = /^\d{4}-\d{2}-\d{2}$/.test(endInput)
    ? new Date(`${endInput}T23:59:59.999+05:30`)
    : new Date(endInput || Number.NaN);
  if (!Number.isFinite(startDate.getTime()) || !Number.isFinite(endDate.getTime())) {
    return { error: "Valid start and end dates are required" };
  }
  if (endDate < startDate) return { error: "End date must be on or after the start date" };
  if (typeof record.isActive !== "boolean") return { error: "Promotion status is required" };

  return {
    data: {
      title,
      offerType: offerType as PromotionOfferType,
      code,
      description,
      discountType: discountType as DiscountType,
      discountValue,
      minOrderAmount,
      startDate,
      endDate,
      isActive: record.isActive,
    },
  };
}

export const getActivePromotions = async (_req: Request, res: Response): Promise<void> => {
  try {
    res.status(200).json({ success: true, data: await listActivePromotions() });
  } catch (error) {
    console.error("Failed to load active promotions:", error);
    res.status(500).json({ success: false, message: "Could not load offers right now." });
  }
};

export const getAdminPromotions = async (_req: Request, res: Response): Promise<void> => {
  try {
    res.status(200).json({ success: true, data: await listPromotionsForAdmin() });
  } catch (error) {
    console.error("Failed to load promotions for admin:", error);
    res.status(500).json({ success: false, message: "Could not load promotions." });
  }
};

export const createPromotionHandler = async (req: Request, res: Response): Promise<void> => {
  const parsed = validatePromotionPayload(req.body);
  if (!parsed.data) {
    res.status(400).json({ success: false, message: parsed.error });
    return;
  }
  try {
    const promotion = await createPromotion(parsed.data);
    res.status(201).json({ success: true, data: promotion });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      res.status(409).json({ success: false, message: "That offer code is already in use." });
      return;
    }
    console.error("Failed to create promotion:", error);
    res.status(500).json({ success: false, message: "Could not create this promotion." });
  }
};

export const updatePromotionHandler = async (req: Request, res: Response): Promise<void> => {
  const id = typeof req.params.id === "string" ? req.params.id.trim() : "";
  if (!id) {
    res.status(400).json({ success: false, message: "Promotion ID is required." });
    return;
  }
  const parsed = validatePromotionPayload(req.body);
  if (!parsed.data) {
    res.status(400).json({ success: false, message: parsed.error });
    return;
  }
  try {
    const promotion = await updatePromotion(id, parsed.data);
    res.status(200).json({ success: true, data: promotion });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      res.status(409).json({ success: false, message: "That offer code is already in use." });
      return;
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      res.status(404).json({ success: false, message: "Promotion not found." });
      return;
    }
    console.error("Failed to update promotion:", error);
    res.status(500).json({ success: false, message: "Could not update this promotion." });
  }
};
