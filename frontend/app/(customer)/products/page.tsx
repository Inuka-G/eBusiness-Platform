"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import ProductCard from "@/components/customer/ProductCard";
import { getAvailableProducts } from "@/lib/api/products";
import type { Product } from "@/types/product";

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    getAvailableProducts()
      .then((data) => {
        if (active) setProducts(data);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load products. Please try again.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-primary">
            Fresh from our kitchen
          </p>
          <h1 className="font-headline text-4xl font-bold text-on-surface">
            Product Catalogue
          </h1>
          <p className="max-w-2xl text-on-surface-variant">
            Browse Hasi&apos;s homemade treats and add your favourites to the cart.
          </p>
        </div>
        <Link
          href="/cart"
          className="inline-flex items-center justify-center gap-2 self-start rounded-lg border border-primary px-4 py-2.5 text-sm font-bold text-primary transition hover:bg-primary/5 sm:self-auto"
        >
          <span className="material-symbols-outlined text-lg">shopping_bag</span>
          View Cart
        </Link>
      </header>

      {loading ? (
        <div className="rounded-2xl border border-outline-variant/50 bg-surface-container-lowest p-8 text-center text-sm text-on-surface-variant">
          Loading available products...
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-xl border border-error/30 bg-error-container/60 px-4 py-3 text-sm font-medium text-error"
        >
          {error}
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-2xl border border-outline-variant/50 bg-surface-container-lowest p-8 text-center">
          <h2 className="font-headline text-2xl font-bold text-on-surface">
            No products are available right now
          </h2>
          <p className="mt-2 text-sm text-on-surface-variant">
            Please check back soon for freshly prepared treats.
          </p>
        </div>
      ) : (
        <section
          aria-label="Available products"
          className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3"
        >
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </section>
      )}
    </div>
  );
}
