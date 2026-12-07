import prisma from "../config/database.js";

export const listAvailableProducts = async () => {
  const products = await prisma.product.findMany({
    where: { isAvailable: true },
    orderBy: [{ category: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      category: true,
      unit: true,
      sellingPrice: true,
      imageUrl: true,
      isCustomizable: true,
    },
  });

  return products.map((product) => ({
    ...product,
    sellingPrice: Number(product.sellingPrice),
  }));
};
