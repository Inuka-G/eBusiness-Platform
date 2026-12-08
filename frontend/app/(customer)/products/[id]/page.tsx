import { Suspense } from "react";
import ProductDetailClient from "./ProductDetailClient";

export default function ProductDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-outline-variant/50 bg-surface-container-lowest p-12 text-center text-sm text-on-surface-variant">
          Loading product details...
        </div>
      }
    >
      <ProductDetailClient />
    </Suspense>
  );
}
