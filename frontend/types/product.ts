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
