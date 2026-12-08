import { Prisma } from "@prisma/client";
import prisma from "../config/database.js";
import {
  customOrderInclude,
  findCustomOrder,
  listAllCustomOrders,
  listCustomerCustomOrders,
} from "../models/quotation.model.js";
import { calculateQuotation } from "./costing.service.js";

export class QuotationServiceError extends Error {
  constructor(
    message: string,
    readonly statusCode = 400,
  ) {
    super(message);
    this.name = "QuotationServiceError";
  }
}

interface CustomOrderRequestInput {
  description: string;
  quantity: number;
  requestedDate: string;
  occasion?: string;
  flavorPreferences?: string;
  specialRequirements?: string;
  referenceImageUrl?: string;
  deliveryMethod?: "PICKME_FLASH" | "OWNER_DELIVERY" | "PICKUP";
  deliveryAddress?: string;
  deliveryPhone?: string;
}

interface IngredientInput {
  ingredientId: string;
  quantity: number;
}

interface SaveQuotationInput {
  ingredients: IngredientInput[];
  labourCost: number;
  additionalExpenses: number;
  deliveryFee: number;
  profitMarginPercent: number;
  validUntil?: string;
  notes?: string;
}

const numberValue = (value: Prisma.Decimal | number): number => Number(value);

const serializeOrder = (order: Awaited<ReturnType<typeof findCustomOrder>>) => {
  if (!order) return null;
  const quotation = order.quotation;
  return {
    ...order,
    subtotal: numberValue(order.subtotal),
    deliveryFee: numberValue(order.deliveryFee),
    totalAmount: numberValue(order.totalAmount),
    estimatedCost: numberValue(order.estimatedCost),
    estimatedProfit: numberValue(order.estimatedProfit),
    quotation: quotation
      ? {
          ...quotation,
          ingredientsCost: numberValue(quotation.ingredientsCost),
          additionalExpenses: numberValue(quotation.additionalExpenses),
          labourCost: numberValue(quotation.labourCost),
          profitMarginPercent: numberValue(quotation.profitMarginPercent),
          profitMarginAmount: numberValue(quotation.profitMarginAmount),
          deliveryFee: numberValue(quotation.deliveryFee),
          totalQuotedPrice: numberValue(quotation.totalQuotedPrice),
          advancePayment: Math.round(numberValue(quotation.totalQuotedPrice) * 50) / 100,
          ingredients: quotation.ingredients.map((item) => ({
            ...item,
            quantity: numberValue(item.quantity),
            unitPriceSnapshot: numberValue(item.unitPriceSnapshot),
            lineCost: numberValue(item.lineCost),
            ingredient: {
              ...item.ingredient,
              currentStock: numberValue(item.ingredient.currentStock),
            },
          })),
        }
      : null,
  };
};

const parseRequestedDate = (value: string): Date => {
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) {
    throw new QuotationServiceError("Please select a valid preferred date");
  }
  const minimum = new Date();
  minimum.setHours(0, 0, 0, 0);
  minimum.setDate(minimum.getDate() + 3);
  if (date < minimum) {
    throw new QuotationServiceError(
      "Customized orders must be placed at least three days before the event",
    );
  }
  return date;
};

const createReference = (prefix: string): string => {
  const stamp = Date.now().toString().slice(-9);
  const random = Math.floor(100 + Math.random() * 900);
  return `${prefix}-${stamp}-${random}`;
};

export const createCustomOrderRequest = async (
  customerId: string,
  input: CustomOrderRequestInput,
) => {
  const description = input.description?.trim();
  if (!description || description.length < 10 || description.length > 1500) {
    throw new QuotationServiceError(
      "Please describe the customized order in 10 to 1500 characters",
    );
  }
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > 100) {
    throw new QuotationServiceError("Quantity must be a whole number from 1 to 100");
  }
  const requestedDate = parseRequestedDate(input.requestedDate);

  const order = await prisma.order.create({
    data: {
      orderNumber: createReference("CUS"),
      customerId,
      orderType: "CUSTOM",
      status: "PENDING_REVIEW",
      deliveryMethod: input.deliveryMethod ?? "PICKME_FLASH",
      deliveryAddress: input.deliveryAddress?.trim() || null,
      deliveryPhone: input.deliveryPhone?.trim() || null,
      customDescription: description,
      occasion: input.occasion?.trim() || null,
      servingSize: String(input.quantity),
      flavorPreferences: input.flavorPreferences?.trim() || null,
      referenceImageUrl: input.referenceImageUrl?.trim() || null,
      requestedDate,
      customerNotes: input.specialRequirements?.trim() || null,
      items: {
        create: {
          itemName: "Customized food order",
          quantity: input.quantity,
          unitPrice: 0,
          subtotal: 0,
        },
      },
      statusHistory: {
        create: {
          status: "PENDING_REVIEW",
          note: "Customized order request submitted by customer",
          changedById: customerId,
        },
      },
    },
    include: customOrderInclude,
  });
  return serializeOrder(order);
};

export const getCustomerCustomOrders = async (customerId: string) =>
  (await listCustomerCustomOrders(customerId)).map((order) => serializeOrder(order));

export const getAdminCustomOrders = async () =>
  (await listAllCustomOrders()).map((order) => serializeOrder(order));

export const getQuotationIngredients = async () => {
  const ingredients = await prisma.ingredient.findMany({ orderBy: { name: "asc" } });
  return ingredients.map((ingredient) => ({
    ...ingredient,
    currentStock: numberValue(ingredient.currentStock),
    reservedStock: numberValue(ingredient.reservedStock),
    reorderLevel: numberValue(ingredient.reorderLevel),
    currentUnitPrice: numberValue(ingredient.currentUnitPrice),
  }));
};

export const saveQuotation = async (orderId: string, input: SaveQuotationInput) => {
  const order = await findCustomOrder(orderId);
  if (!order) throw new QuotationServiceError("Customized order not found", 404);
  if (!Array.isArray(input.ingredients) || input.ingredients.length === 0) {
    throw new QuotationServiceError("Select at least one ingredient");
  }

  const merged = new Map<string, number>();
  for (const item of input.ingredients) {
    const quantity = Number(item.quantity);
    if (!item.ingredientId || !Number.isFinite(quantity) || quantity <= 0) {
      throw new QuotationServiceError("Each ingredient must have a valid quantity");
    }
    merged.set(item.ingredientId, (merged.get(item.ingredientId) ?? 0) + quantity);
  }

  const ingredients = await prisma.ingredient.findMany({
    where: { id: { in: [...merged.keys()] } },
  });
  if (ingredients.length !== merged.size) {
    throw new QuotationServiceError("One or more selected ingredients no longer exist");
  }

  const lines = ingredients.map((ingredient) => {
    const quantity = merged.get(ingredient.id) ?? 0;
    const unitPrice = numberValue(ingredient.currentUnitPrice);
    return {
      ingredientId: ingredient.id,
      quantity,
      unit: ingredient.unit,
      unitPriceSnapshot: unitPrice,
      lineCost: Math.round(quantity * unitPrice * 100) / 100,
    };
  });
  const ingredientsCost = lines.reduce((total, line) => total + line.lineCost, 0);
  const costs = calculateQuotation({
    ingredientsCost,
    labourCost: Number(input.labourCost),
    additionalExpenses: Number(input.additionalExpenses),
    deliveryFee: Number(input.deliveryFee),
    profitMarginPercent: Number(input.profitMarginPercent),
  });

  let validUntil: Date | null = null;
  if (input.validUntil) {
    validUntil = new Date(`${input.validUntil}T23:59:59`);
    if (Number.isNaN(validUntil.getTime()) || validUntil < new Date()) {
      throw new QuotationServiceError("Quotation validity date must be in the future");
    }
  }

  await prisma.$transaction(async (tx) => {
    const quotation = await tx.quotation.upsert({
      where: { orderId },
      create: {
        quotationNumber: createReference("QUO"),
        orderId,
        customerId: order.customerId,
        status: "DRAFT",
        ingredientsCost: costs.ingredientsCost,
        additionalExpenses: costs.additionalExpenses,
        labourCost: costs.labourCost,
        profitMarginPercent: costs.profitMarginPercent,
        profitMarginAmount: costs.profitMarginAmount,
        deliveryFee: costs.deliveryFee,
        totalQuotedPrice: costs.totalQuotedPrice,
        validUntil,
        notes: input.notes?.trim() || null,
      },
      update: {
        status: "DRAFT",
        ingredientsCost: costs.ingredientsCost,
        additionalExpenses: costs.additionalExpenses,
        labourCost: costs.labourCost,
        profitMarginPercent: costs.profitMarginPercent,
        profitMarginAmount: costs.profitMarginAmount,
        deliveryFee: costs.deliveryFee,
        totalQuotedPrice: costs.totalQuotedPrice,
        validUntil,
        notes: input.notes?.trim() || null,
        sentAt: null,
        respondedAt: null,
      },
    });
    await tx.quotationIngredient.deleteMany({ where: { quotationId: quotation.id } });
    await tx.quotationIngredient.createMany({
      data: lines.map((line) => ({ ...line, quotationId: quotation.id })),
    });
    await tx.order.update({
      where: { id: orderId },
      data: {
        status: "PENDING_REVIEW",
        estimatedCost: costs.baseCost,
        estimatedProfit: costs.profitMarginAmount,
        deliveryFee: costs.deliveryFee,
        subtotal: costs.totalQuotedPrice - costs.deliveryFee,
        totalAmount: costs.totalQuotedPrice,
      },
    });
  });

  return serializeOrder(await findCustomOrder(orderId));
};

export const sendQuotation = async (quotationId: string) => {
  const quotation = await prisma.quotation.findUnique({ where: { id: quotationId } });
  if (!quotation) throw new QuotationServiceError("Quotation not found", 404);
  await prisma.$transaction([
    prisma.quotation.update({
      where: { id: quotationId },
      data: { status: "SENT", sentAt: new Date(), respondedAt: null },
    }),
    prisma.order.update({
      where: { id: quotation.orderId },
      data: {
        status: "QUOTED",
        statusHistory: {
          create: { status: "QUOTED", note: "Quotation sent to customer" },
        },
      },
    }),
  ]);
  return serializeOrder(await findCustomOrder(quotation.orderId));
};

export const respondToQuotation = async (
  customerId: string,
  quotationId: string,
  action: "ACCEPT" | "REJECT" | "REVISION",
  revisionMessage?: string,
) => {
  const quotation = await prisma.quotation.findFirst({
    where: { id: quotationId, customerId },
  });
  if (!quotation) throw new QuotationServiceError("Quotation not found", 404);
  if (quotation.status !== "SENT") {
    throw new QuotationServiceError("Only a sent quotation can be answered");
  }
  if (quotation.validUntil && quotation.validUntil < new Date()) {
    await prisma.quotation.update({ where: { id: quotationId }, data: { status: "EXPIRED" } });
    throw new QuotationServiceError("This quotation has expired");
  }

  if (action === "REVISION") {
    const message = revisionMessage?.trim();
    if (!message || message.length < 5 || message.length > 500) {
      throw new QuotationServiceError("Explain the requested revision in 5 to 500 characters");
    }
    const existingNotes = quotation.notes?.trim();
    await prisma.$transaction([
      prisma.quotation.update({
        where: { id: quotationId },
        data: {
          status: "DRAFT",
          respondedAt: new Date(),
          notes: `${existingNotes ? `${existingNotes}\n\n` : ""}Customer revision request: ${message}`,
        },
      }),
      prisma.order.update({
        where: { id: quotation.orderId },
        data: {
          status: "PENDING_REVIEW",
          statusHistory: {
            create: { status: "PENDING_REVIEW", note: `Revision requested: ${message}`, changedById: customerId },
          },
        },
      }),
    ]);
  } else {
    const accepted = action === "ACCEPT";
    await prisma.$transaction([
      prisma.quotation.update({
        where: { id: quotationId },
        data: { status: accepted ? "ACCEPTED" : "REJECTED", respondedAt: new Date() },
      }),
      prisma.order.update({
        where: { id: quotation.orderId },
        data: {
          // Acceptance does not confirm or reserve stock. Payment confirmation owns that transition.
          status: accepted ? "QUOTED" : "CANCELLED",
          ...(accepted ? {} : { cancelledAt: new Date() }),
          statusHistory: {
            create: {
              status: accepted ? "QUOTED" : "CANCELLED",
              note: accepted
                ? "Quotation accepted; 50% advance payment is pending"
                : "Quotation rejected by customer",
              changedById: customerId,
            },
          },
        },
      }),
    ]);
  }
  return serializeOrder(await findCustomOrder(quotation.orderId));
};
