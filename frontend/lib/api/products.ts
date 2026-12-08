import { apiRequest } from "@/lib/api/client";
import type { AdminProduct, Product, ProductPayload } from "@/types/product";

export const getAvailableProducts = (): Promise<Product[]> =>
  apiRequest<Product[]>("/products", { method: "GET", skipAuth: true });

export const getProductById = (id: string): Promise<Product> =>
  apiRequest<Product>(`/products/${encodeURIComponent(id)}`, {
    method: "GET",
    skipAuth: true,
  });

export const getAdminProducts = (): Promise<AdminProduct[]> =>
  apiRequest<AdminProduct[]>("/products/admin", { method: "GET" });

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
