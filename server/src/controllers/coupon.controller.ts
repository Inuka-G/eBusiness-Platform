import { Prisma } from "@prisma/client";
import type { Request, Response } from "express";
import {
  applyCouponToOrder,
  CouponServiceError,
  createCoupon,
  deleteCoupon,
  listCouponsForAdmin,
  removeCouponFromOrder,
  updateCoupon,
  validateCouponForSubtotal,
  type CouponInput,
} from "../services/coupon.service.js";

const parseAmount = (value: unknown, allowEmpty = false): number | null => {
  if ((value === null || value === undefined || value === "") && allowEmpty) return null;
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && !value.trim()) return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
};

const parseDateBoundary = (input: unknown, boundary: "start" | "end"): Date => {
  if (typeof input !== "string" || !input.trim()) {
    return new Date(Number.NaN);
  }
  const trimmed = input.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return new Date(
      boundary === "start"
        ? `${trimmed}T00:00:00+05:30`
        : `${trimmed}T23:59:59.999+05:30`,
    );
  }
  return new Date(trimmed);
};

/**
 * Validates and normalizes admin coupon create/update payloads.
 */
export function validateCouponPayload(body: unknown): {
  data?: CouponInput;
  error?: string;
} {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Invalid coupon payload" };
  }

  const record = body as Record<string, unknown>;

  if (typeof record.code !== "string") {
    return { error: "Coupon code is required" };
  }
  const code = record.code.trim().toUpperCase();
  if (!code || code.length < 2 || code.length > 32 || !/^[A-Z0-9_-]+$/.test(code)) {
    return {
      error: "Coupon code must be 2–32 characters using only letters, numbers, hyphens, or underscores",
    };
  }

  const title = typeof record.title === "string" ? record.title.trim() : "";
  if (!title || title.length > 100) {
    return { error: "Coupon title is required and must be at most 100 characters" };
  }

  const description =
    record.description === undefined || record.description === null
      ? null
      : typeof record.description === "string"
        ? record.description.trim() || null
        : undefined;
  if (description === undefined || (description !== null && description.length > 500)) {
    return { error: "Description must be at most 500 characters" };
  }

  const discountPercentage = parseAmount(record.discountPercentage);
  if (discountPercentage === null || discountPercentage <= 0 || discountPercentage > 100) {
    return { error: "Discount percentage must be greater than 0 and at most 100" };
  }

  const minOrderAmount = parseAmount(record.minOrderAmount, true);
  if (
    minOrderAmount === null &&
    record.minOrderAmount !== undefined &&
    record.minOrderAmount !== null &&
    record.minOrderAmount !== ""
  ) {
    return { error: "Minimum order must be a non-negative amount" };
  }
  if (minOrderAmount !== null && minOrderAmount < 0) {
    return { error: "Minimum order must be a non-negative amount" };
  }

  const startDate = parseDateBoundary(record.startDate, "start");
  const endDate = parseDateBoundary(record.endDate, "end");
  if (!Number.isFinite(startDate.getTime()) || !Number.isFinite(endDate.getTime())) {
    return { error: "Valid start and end dates are required" };
  }
  if (endDate < startDate) {
    return { error: "End date must be on or after the start date" };
  }

  if (typeof record.isActive !== "boolean") {
    return { error: "Coupon status is required" };
  }

  return {
    data: {
      code,
      title,
      description,
      discountPercentage,
      minOrderAmount,
      startDate,
      endDate,
      isActive: record.isActive,
    },
  };
}

const sendCouponError = (res: Response, error: unknown, fallback: string) => {
  if (error instanceof CouponServiceError) {
    res.status(error.statusCode).json({ success: false, message: error.message });
    return;
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      res.status(409).json({ success: false, message: "That coupon code is already in use." });
      return;
    }
    if (error.code === "P2025") {
      res.status(404).json({ success: false, message: "Coupon not found." });
      return;
    }
  }
  console.error(fallback, error);
  res.status(500).json({ success: false, message: fallback });
};

export const getAdminCouponsHandler = async (_req: Request, res: Response): Promise<void> => {
  try {
    res.status(200).json({ success: true, data: await listCouponsForAdmin() });
  } catch (error) {
    sendCouponError(res, error, "Could not load coupons.");
  }
};

export const createCouponHandler = async (req: Request, res: Response): Promise<void> => {
  const parsed = validateCouponPayload(req.body);
  if (!parsed.data) {
    res.status(400).json({ success: false, message: parsed.error });
    return;
  }
  try {
    const coupon = await createCoupon(parsed.data);
    res.status(201).json({ success: true, data: coupon });
  } catch (error) {
    sendCouponError(res, error, "Could not create this coupon.");
  }
};

export const updateCouponHandler = async (req: Request, res: Response): Promise<void> => {
  const id = typeof req.params.id === "string" ? req.params.id.trim() : "";
  if (!id) {
    res.status(400).json({ success: false, message: "Coupon ID is required." });
    return;
  }
  const parsed = validateCouponPayload(req.body);
  if (!parsed.data) {
    res.status(400).json({ success: false, message: parsed.error });
    return;
  }
  try {
    const coupon = await updateCoupon(id, parsed.data);
    res.status(200).json({ success: true, data: coupon });
  } catch (error) {
    sendCouponError(res, error, "Could not update this coupon.");
  }
};

export const deleteCouponHandler = async (req: Request, res: Response): Promise<void> => {
  const id = typeof req.params.id === "string" ? req.params.id.trim() : "";
  if (!id) {
    res.status(400).json({ success: false, message: "Coupon ID is required." });
    return;
  }
  try {
    await deleteCoupon(id);
    res.status(200).json({ success: true, data: { id } });
  } catch (error) {
    sendCouponError(res, error, "Could not delete this coupon.");
  }
};

export const validateCouponHandler = async (req: Request, res: Response): Promise<void> => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const code = typeof body.code === "string" ? body.code : "";
  const subtotal = parseAmount(body.subtotal);

  if (!code.trim()) {
    res.status(400).json({ success: false, message: "Enter a coupon code." });
    return;
  }
  if (subtotal === null || subtotal < 0) {
    res.status(400).json({ success: false, message: "A valid order subtotal is required." });
    return;
  }

  try {
    const result = await validateCouponForSubtotal(code, subtotal);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    sendCouponError(res, error, "Could not validate this coupon.");
  }
};

export const applyCouponToOrderHandler = async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    res.status(401).json({ success: false, message: "Authentication required" });
    return;
  }
  const orderId = typeof req.params.orderId === "string" ? req.params.orderId.trim() : "";
  if (!orderId) {
    res.status(400).json({ success: false, message: "Order ID is required." });
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const code = typeof body.code === "string" ? body.code : "";
  if (!code.trim()) {
    res.status(400).json({ success: false, message: "Enter a coupon code." });
    return;
  }

  try {
    const result = await applyCouponToOrder(req.user, orderId, code);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    sendCouponError(res, error, "Could not apply coupon to this order.");
  }
};

export const removeCouponFromOrderHandler = async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    res.status(401).json({ success: false, message: "Authentication required" });
    return;
  }
  const orderId = typeof req.params.orderId === "string" ? req.params.orderId.trim() : "";
  if (!orderId) {
    res.status(400).json({ success: false, message: "Order ID is required." });
    return;
  }

  try {
    const result = await removeCouponFromOrder(req.user, orderId);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    sendCouponError(res, error, "Could not remove coupon from this order.");
  }
};
