import { apiRequest } from "@/lib/api/client";
import type { Product } from "@/types/product";

export const getAvailableProducts = (): Promise<Product[]> =>
  apiRequest<Product[]>("/products", { method: "GET", skipAuth: true });
