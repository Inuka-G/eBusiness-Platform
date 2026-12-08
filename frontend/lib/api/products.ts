import { apiRequest } from "@/lib/api/client";
import type { AdminProduct, CatalogueProduct, Product, ProductPayload } from "@/types/product";

export const getAvailableProducts = (): Promise<Product[]> =>
  apiRequest<Product[]>("/products", { method: "GET", skipAuth: true });

export const getProductById = (id: string): Promise<Product> =>
  apiRequest<Product>(`/products/${encodeURIComponent(id)}`, {
    method: "GET",
    skipAuth: true,
  });

export const getAdminProducts = (): Promise<AdminProduct[]> =>
  apiRequest<AdminProduct[]>("/products/admin", { method: "GET" });

export const uploadAdminProductImage = async (file: File): Promise<string> => {
  const result = await apiRequest<{ imageUrl: string }>("/products/images", {
    method: "POST",
    headers: { "Content-Type": file.type },
    body: file,
  });
  return result.imageUrl;
};

export const importStarterCatalogue = (products: ProductPayload[]): Promise<{ created: number; submitted: number }> =>
  apiRequest<{ created: number; submitted: number }>("/products/import-catalogue", {
    method: "POST",
    body: JSON.stringify({ products }),
  });

export const starterCataloguePayloads = (catalogue: CatalogueProduct[]): ProductPayload[] => {
  const toSlug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  return catalogue.flatMap((item) => {
    const options = item.options.length ? item.options : [{ label: "Quotation", price: 0 }];
    return options.map((option) => {
      const hasVariants = item.options.length > 1;
      const isQuoteProduct = item.options.length === 0;
      const name = hasVariants ? `${item.name} - ${option.label.replace("·", "-").trim()}` : item.name;
      const slug = item.id === "chicken-sausage-pizza" && option.label === "Large"
        ? "chicken-pizza-l"
        : `${item.id}${hasVariants ? `-${toSlug(option.label)}` : ""}`;
      const unit = item.priceUnit?.replace(/^per\s+/i, "")
        ?? (option.label === "10 pieces" ? "10-piece pack"
          : option.label === "100 g portion" ? "100 g"
            : item.id === "spicy-egg-pasta" ? "portion" : "unit");

      return {
        name,
        slug,
        category: item.category,
        description: item.description,
        unit,
        sellingPrice: option.price,
        estimatedCost: 0,
        imageUrl: item.image ?? null,
        isAvailable: true,
        isCustomizable: isQuoteProduct,
      };
    });
  });
};

export const createAdminProduct = (
  payload: ProductPayload,
): Promise<AdminProduct> =>
  apiRequest<AdminProduct>("/products", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const updateAdminProduct = (
  id: string,
  payload: Partial<ProductPayload>,
): Promise<AdminProduct> =>
  apiRequest<AdminProduct>(`/products/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });

export const deleteAdminProduct = (
  id: string,
): Promise<{ id: string; deleted: boolean }> =>
  apiRequest<{ id: string; deleted: boolean }>(
    `/products/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
