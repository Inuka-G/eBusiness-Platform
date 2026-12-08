export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  category: string;
  unit: string;
  sellingPrice: number;
  imageUrl: string | null;
  isAvailable?: boolean;
  isCustomizable: boolean;
}

export interface AdminProduct extends Product {
  estimatedCost: number;
  isAvailable: boolean;
  createdAt: string;
  updatedAt: string;
  orderCount?: number;
  recipeItemCount?: number;
}

export interface ProductPayload {
  name: string;
  slug?: string;
  description?: string | null;
  category: string;
  unit: string;
  sellingPrice: number;
  estimatedCost?: number;
  imageUrl?: string | null;
  isAvailable: boolean;
  isCustomizable: boolean;
}

export interface ProductPriceOption {
  label: string;
  price: number;
}

export interface CatalogueProduct {
  id: string;
  name: string;
  category: string;
  description: string;
  image?: string;
  imageAlt?: string;
  imagePosition?: string;
  options: ProductPriceOption[];
  priceUnit?: string;
}
