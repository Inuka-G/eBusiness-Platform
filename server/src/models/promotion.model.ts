import { Prisma, type DiscountType, type PromotionOfferType } from "@prisma/client";
import prisma from "../config/database.js";

export interface PromotionInput {
  title: string;
  offerType: PromotionOfferType;
  code: string | null;
  description: string | null;
  discountType: DiscountType;
  discountValue: number;
  minOrderAmount: number | null;
  startDate: Date;
  endDate: Date;
  isActive: boolean;
}

const promotionSelect = {
  id: true,
  title: true,
  offerType: true,
  code: true,
  description: true,
  discountType: true,
  discountValue: true,
  minOrderAmount: true,
  startDate: true,
  endDate: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

type PromotionRecord = Prisma.PromotionGetPayload<{ select: typeof promotionSelect }>;

const mapPromotion = (promotion: PromotionRecord) => ({
  ...promotion,
  discountValue: Number(promotion.discountValue),
  minOrderAmount: promotion.minOrderAmount === null ? null : Number(promotion.minOrderAmount),
});

export const listActivePromotions = async (now = new Date()) => {
  const promotions = await prisma.promotion.findMany({
    where: { isActive: true, startDate: { lte: now }, endDate: { gte: now } },
    orderBy: [{ endDate: "asc" }, { createdAt: "desc" }],
    select: promotionSelect,
  });
  return promotions.map(mapPromotion);
};

export const listPromotionsForAdmin = async () => {
  const promotions = await prisma.promotion.findMany({
    orderBy: [{ isActive: "desc" }, { startDate: "desc" }],
    select: promotionSelect,
  });
  return promotions.map(mapPromotion);
};

export const createPromotion = async (input: PromotionInput) => {
  const promotion = await prisma.promotion.create({
    data: {
      ...input,
      discountValue: new Prisma.Decimal(input.discountValue.toFixed(2)),
      minOrderAmount: input.minOrderAmount === null
        ? null
        : new Prisma.Decimal(input.minOrderAmount.toFixed(2)),
    },
    select: promotionSelect,
  });
  return mapPromotion(promotion);
};

export const updatePromotion = async (id: string, input: PromotionInput) => {
  const promotion = await prisma.promotion.update({
    where: { id },
    data: {
      ...input,
      discountValue: new Prisma.Decimal(input.discountValue.toFixed(2)),
      minOrderAmount: input.minOrderAmount === null
        ? null
        : new Prisma.Decimal(input.minOrderAmount.toFixed(2)),
    },
    select: promotionSelect,
  });
  return mapPromotion(promotion);
};

export const deletePromotion = async (id: string) => {
  await prisma.promotion.delete({ where: { id } });
};
