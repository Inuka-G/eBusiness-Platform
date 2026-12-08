"use client";

/* eslint-disable @next/next/no-img-element */

import { useState } from "react";
import Link from "next/link";
import { useCart } from "@/components/cart/CartProvider";
import { formatLKR } from "@/lib/utils/currency";
import type { Product } from "@/types/product";

export default function ProductCard({ product }: { product: Product }) {
  const { addItem } = useCart();
  const [added, setAdded] = useState(false);
  const quoteOnly = product.isCustomizable && product.sellingPrice === 0;

  const handleAdd = () => {
    addItem(product);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1400);
  };

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-outline-variant/50 bg-surface-container-lowest shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      {product.imageUrl ? (
        <Link href={`/products/${product.id}`} aria-label={`View ${product.name} details`} className="block overflow-hidden">
        <img
          src={product.imageUrl}
          alt={product.name}
          className="h-52 w-full bg-surface-container object-cover"
        />
        </Link>
      ) : (
        <Link href={`/products/${product.id}`} aria-label={`View ${product.name} details`} className="flex h-52 items-center justify-center bg-surface-container-low text-primary/75">
          <span className="material-symbols-outlined text-6xl" aria-hidden="true">
            bakery_dining
          </span>
        </Link>
      )}

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <span className="rounded-full bg-secondary-container/60 px-3 py-1 text-xs font-bold text-secondary">
            {product.category}
          </span>
          {product.isCustomizable && (
            <span className="text-xs font-bold text-tertiary">Customizable</span>
          )}
        </div>
        <h2 className="mt-3 font-headline text-lg font-bold text-on-surface sm:text-xl">
          <Link href={`/products/${product.id}`} className="hover:text-primary">
            {product.name}
          </Link>
        </h2>
        {product.description && product.category !== "Cakes" && (
          <p className="mt-2 line-clamp-3 text-sm leading-6 text-on-surface-variant">
            {product.description}
          </p>
        )}

        <div className="mt-auto flex items-end justify-between gap-3 pt-6">
          {quoteOnly ? (
            <>
              <p className="text-sm font-bold text-primary">Request a quotation</p>
              <Link href="/custom-order" className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-white transition hover:bg-primary-container">
                Request Custom Order
              </Link>
            </>
          ) : (
            <>
              <p className="text-lg font-bold tabular-nums text-primary">
                {formatLKR(product.sellingPrice)}
                <span className="ml-1 text-xs font-normal text-on-surface-variant">
                  / {product.unit}
                </span>
              </p>
              <button
                type="button"
                onClick={handleAdd}
                className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-white transition hover:bg-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  {added ? "check" : "add_shopping_cart"}
                </span>
                {added ? "Added" : "Add to Cart"}
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  );
}
