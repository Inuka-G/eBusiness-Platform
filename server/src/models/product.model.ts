import { Prisma } from "@prisma/client";
import prisma from "../config/database.js";

export interface ProductCreateInput {
  name: string;
  slug: string;
  description?: string | null;
  category: string;
  unit?: string;
  sellingPrice: number;
  estimatedCost?: number;
  imageUrl?: string | null;
  isAvailable?: boolean;
  isCustomizable?: boolean;
}

export interface ProductUpdateInput {
  name?: string;
  slug?: string;
  description?: string | null;
  category?: string;
  unit?: string;
  sellingPrice?: number;
  estimatedCost?: number;
  imageUrl?: string | null;
  isAvailable?: boolean;
  isCustomizable?: boolean;
}

const publicProductSelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  category: true,
  unit: true,
  sellingPrice: true,
  imageUrl: true,
  isAvailable: true,
  isCustomizable: true,
} as const;

const adminProductSelect = {
  ...publicProductSelect,
  estimatedCost: true,
  createdAt: true,
  updatedAt: true,
  _count: {
    select: {
      orderItems: true,
      recipeItems: true,
    },
  },
} as const;

function mapPublicProduct(product: {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  category: string;
  unit: string;
  sellingPrice: Prisma.Decimal;
  imageUrl: string | null;
  isAvailable: boolean;
  isCustomizable: boolean;
}) {
  return {
    ...product,
    sellingPrice: Number(product.sellingPrice),
  };
}

function mapAdminProduct(product: {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  category: string;
  unit: string;
  sellingPrice: Prisma.Decimal;
  estimatedCost: Prisma.Decimal;
  imageUrl: string | null;
  isAvailable: boolean;
  isCustomizable: boolean;
  createdAt: Date;
  updatedAt: Date;
  _count: { orderItems: number; recipeItems: number };
}) {
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    description: product.description,
    category: product.category,
    unit: product.unit,
    sellingPrice: Number(product.sellingPrice),
    estimatedCost: Number(product.estimatedCost),
    imageUrl: product.imageUrl,
    isAvailable: product.isAvailable,
    isCustomizable: product.isCustomizable,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
    orderCount: product._count.orderItems,
    recipeItemCount: product._count.recipeItems,
  };
}

export const listAvailableProducts = async () => {
  const products = await prisma.product.findMany({
    where: { isAvailable: true },
    orderBy: [{ category: "asc" }, { name: "asc" }],
    select: publicProductSelect,
  });

  return products.map(mapPublicProduct);
};

export const findAvailableProductByIdOrSlug = async (idOrSlug: string) => {
  const product = await prisma.product.findFirst({
    where: {
      isAvailable: true,
      OR: [{ id: idOrSlug }, { slug: idOrSlug }],
    },
    select: publicProductSelect,
  });

  return product ? mapPublicProduct(product) : null;
};

export const listAllProductsForAdmin = async () => {
  const products = await prisma.product.findMany({
    orderBy: [{ category: "asc" }, { name: "asc" }],
    select: adminProductSelect,
  });

  return products.map(mapAdminProduct);
};

export const createProduct = async (input: ProductCreateInput) => {
  const product = await prisma.product.create({
    data: {
      name: input.name,
      slug: input.slug,
      description: input.description ?? null,
      category: input.category,
      unit: input.unit ?? "unit",
      sellingPrice: new Prisma.Decimal(input.sellingPrice.toFixed(2)),
      estimatedCost: new Prisma.Decimal((input.estimatedCost ?? 0).toFixed(2)),
      imageUrl: input.imageUrl ?? null,
      isAvailable: input.isAvailable ?? true,
      isCustomizable: input.isCustomizable ?? false,
    },
    select: adminProductSelect,
  });

  return mapAdminProduct(product);
};

export const createProductsIfMissing = async (inputs: ProductCreateInput[]) => {
  const result = await prisma.product.createMany({
    data: inputs.map((input) => ({
      name: input.name,
      slug: input.slug,
      description: input.description ?? null,
      category: input.category,
      unit: input.unit ?? "unit",
      sellingPrice: new Prisma.Decimal(input.sellingPrice.toFixed(2)),
      estimatedCost: new Prisma.Decimal((input.estimatedCost ?? 0).toFixed(2)),
      imageUrl: input.imageUrl ?? null,
      isAvailable: input.isAvailable ?? true,
      isCustomizable: input.isCustomizable ?? false,
    })),
    skipDuplicates: true,
  });

  // Preserve any existing owner-entered details, while filling the missing photo
  // for the earlier large-pizza product that uses this catalogue slug.
  await prisma.product.updateMany({
    where: { slug: "chicken-pizza-l", imageUrl: null },
    data: { imageUrl: "/products/pizza-large.jpeg" },
  });

  return result.count;
};

export const updateProductById = async (id: string, input: ProductUpdateInput) => {
  const data: Prisma.ProductUpdateInput = {};

  if (input.name !== undefined) data.name = input.name;
  if (input.slug !== undefined) data.slug = input.slug;
  if (input.description !== undefined) data.description = input.description;
  if (input.category !== undefined) data.category = input.category;
  if (input.unit !== undefined) data.unit = input.unit;
  if (input.sellingPrice !== undefined) {
    data.sellingPrice = new Prisma.Decimal(input.sellingPrice.toFixed(2));
  }
  if (input.estimatedCost !== undefined) {
    data.estimatedCost = new Prisma.Decimal(input.estimatedCost.toFixed(2));
  }
  if (input.imageUrl !== undefined) data.imageUrl = input.imageUrl;
  if (input.isAvailable !== undefined) data.isAvailable = input.isAvailable;
  if (input.isCustomizable !== undefined) {
    data.isCustomizable = input.isCustomizable;
  }

  const product = await prisma.product.update({
    where: { id },
    data,
    select: adminProductSelect,
  });

  return mapAdminProduct(product);
};

export const deleteProductById = async (id: string) => {
  const existing = await prisma.product.findUnique({
    where: { id },
    select: {
      id: true,
      _count: { select: { orderItems: true } },
    },
  });

  if (!existing) {
    return { status: "NOT_FOUND" as const };
  }

  if (existing._count.orderItems > 0) {
    return { status: "HAS_ORDERS" as const };
  }

  await prisma.product.delete({ where: { id } });
  return { status: "DELETED" as const };
};
