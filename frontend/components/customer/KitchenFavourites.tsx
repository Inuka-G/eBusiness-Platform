"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { getAvailableProducts } from "@/lib/api/products";
import { formatLKR } from "@/lib/utils/currency";
import type { Product } from "@/types/product";

interface FallbackFeaturedItem {
  id: string;
  name: string;
  description: string;
  price: number;
  availability: string;
  image: string;
  alt: string;
  quoteOnly?: boolean;
}

const featuredProductSlugs = ["hot-dog", "red-velvet-cake", "puff-pastry-large-fish"];

const fallbackFeatured: FallbackFeaturedItem[] = [
  {
    id: "hot-dog",
    name: "Hot Dog",
    description: "Jumbo sausage in a soft bun.",
    price: 350,
    availability: "Available Today",
    image: "/products/hot-dog.jpg",
    alt: "Homemade hot dogs with mustard and ketchup",
  },
  {
    id: "red-velvet-cake",
    name: "Red Velvet Cake",
    description: "A made-to-order red velvet celebration cake. Request a quote for your preferred size and finish.",
    price: 0,
    availability: "Made to Order",
    image: "/products/red-velvet-cake.jpeg",
    alt: "Red velvet celebration cake",
    quoteOnly: true,
  },
  {
    id: "puff-pastry",
    name: "Puff Pastry - Large Fish",
    description: "Golden, flaky puff pastry with a savoury fish filling.",
    price: 250,
    availability: "Available Today",
    image: "/products/puff-pastries.jpeg",
    alt: "Homemade golden puff pastries",
  },
];

export default function KitchenFavourites() {
  const { addItem } = useCart();
  const [liveProducts, setLiveProducts] = useState<Product[]>([]);
  const [addedId, setAddedId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getAvailableProducts()
      .then((items) => {
        const featured = featuredProductSlugs
          .map((slug) => items.find((item) => item.slug === slug))
          .filter((item): item is Product => Boolean(item));
        if (active && featured.length === featuredProductSlugs.length) {
          setLiveProducts(featured);
        }
      })
      .catch(() => {
        // Keep the local featured items visible when the API is unavailable.
      });

    return () => {
      active = false;
    };
  }, []);

  const handleAdd = (product: Product) => {
    addItem(product);
    setAddedId(product.id);
    window.setTimeout(() => {
      setAddedId((current) => (current === product.id ? null : current));
    }, 1400);
  };

  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
      {liveProducts.length === 3
        ? liveProducts.map((product) => {
            const quoteOnly = product.isCustomizable && product.sellingPrice === 0;
            return (
              <article
                key={product.id}
                className="flex h-full flex-col overflow-hidden rounded-2xl border border-outline-variant/50 bg-white shadow-sm"
              >
                <Link
                  href={`/products/${product.id}`}
                  aria-label={`View ${product.name} details`}
                  className="block overflow-hidden"
                >
                  {product.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={product.imageUrl}
                      alt={product.name}
                      className="h-52 w-full object-cover transition-transform duration-300 hover:scale-105 sm:h-56"
                    />
                  ) : (
                    <div className="flex h-52 items-center justify-center bg-surface-container text-primary/50 sm:h-56">
                      <span className="material-symbols-outlined text-5xl" aria-hidden="true">bakery_dining</span>
                    </div>
                  )}
                </Link>
                <div className="flex flex-1 flex-col p-5">
                  <Link href={`/products/${product.id}`} className="font-bold text-on-surface hover:text-primary">
                    {product.name}
                  </Link>
                  {product.description && (
                    <p className="mt-2 flex-1 text-sm leading-6 text-on-surface-variant">{product.description}</p>
                  )}
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="font-bold tabular-nums text-primary">
                      {quoteOnly ? "Request a quotation" : <>{formatLKR(product.sellingPrice)}<span className="ml-1 text-xs font-normal text-on-surface-variant">/ {product.unit}</span></>}
                    </span>
                    <span className="rounded-full bg-secondary-container px-3 py-1 text-xs font-bold text-on-secondary-container">
                      {quoteOnly ? "Made to Order" : "Available Today"}
                    </span>
                  </div>
                  {quoteOnly ? (
                    <Link href="/custom-order" className="mt-5 inline-flex items-center justify-center rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-container">
                      Request Custom Order
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleAdd(product)}
                      className="mt-5 inline-flex items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-container"
                    >
                      <span className="material-symbols-outlined text-lg" aria-hidden="true">
                        {addedId === product.id ? "check" : "add_shopping_cart"}
                      </span>
                      {addedId === product.id ? "Added to Cart" : "Add to Cart"}
                    </button>
                  )}
                </div>
              </article>
            );
          })
        : fallbackFeatured.map((product) => (
            <article
              key={product.name}
              className="flex h-full flex-col overflow-hidden rounded-2xl border border-outline-variant/50 bg-white shadow-sm"
            >
              <Link href={`/products/${product.id}`} aria-label={`View ${product.name} details`} className="block overflow-hidden">
                <Image
                  src={product.image}
                  alt={product.alt}
                  width={1200}
                  height={900}
                  className="h-52 w-full object-cover transition-transform duration-300 hover:scale-105 sm:h-56"
                />
              </Link>
              <div className="flex flex-1 flex-col p-5">
                <Link href={`/products/${product.id}`} className="font-bold text-on-surface hover:text-primary">
                  {product.name}
                </Link>
                <p className="mt-2 flex-1 text-sm leading-6 text-on-surface-variant">{product.description}</p>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="font-bold tabular-nums text-primary">
                    {product.quoteOnly ? "Request a quotation" : formatLKR(product.price)}
                  </span>
                  <span className="rounded-full bg-secondary-container px-3 py-1 text-xs font-bold text-on-secondary-container">
                    {product.availability}
                  </span>
                </div>
                <Link
                  href={product.quoteOnly ? "/custom-order" : `/products/${product.id}`}
                  className="mt-5 inline-flex items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-container"
                >
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    {product.quoteOnly ? "cake" : "restaurant_menu"}
                  </span>
                  {product.quoteOnly ? "Request Custom Order" : "View in Menu"}
                </Link>
              </div>
            </article>
          ))}
    </div>
  );
}
