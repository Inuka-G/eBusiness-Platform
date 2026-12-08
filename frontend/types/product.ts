export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  category: string;
  unit: string;
  sellingPrice: number;
  imageUrl: string | null;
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
