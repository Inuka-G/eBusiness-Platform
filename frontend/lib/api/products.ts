import type { CatalogueProduct } from "@/types/product";
import { apiGet } from "@/lib/api/client";

export function getProducts() {
  return apiGet<CatalogueProduct[]>("/products");
}
