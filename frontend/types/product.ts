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
