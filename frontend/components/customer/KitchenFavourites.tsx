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
}

const fallbackFeatured: FallbackFeaturedItem[] = [
  {
    id: "cutlets",
    name: "Fish Cutlet · Large",
    description: "A homemade large fish cutlet with a crisp golden coating.",
    price: 100,
    availability: "Order Ahead",
    image: "/products/fish-cutlets.jpeg",
    alt: "Homemade fish cutlets",
  },
  {
    id: "chicken-sausage-pizza",
    name: "Chicken & Sausage Pizza · Small",
    description: "A small homemade pizza topped with chicken and sausage.",
    price: 1250,
    availability: "3 Days Notice",
    image: "/products/chicken-pizza.jpeg",
    alt: "Chicken and sausage pizza",
  },
  {
    id: "creamy-cheese-chicken-pasta",
    name: "Creamy Cheese & Chicken Pasta",
    description: "Creamy pasta with cheese and chicken, 100 g portion.",
    price: 850,
    availability: "Order Ahead",
    image: "/products/creamy-chicken-pasta.jpeg",
    alt: "Creamy cheese and chicken pasta",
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
        if (active && items.length > 0) {
          setLiveProducts(items.slice(0, 3));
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
      {liveProducts.length > 0
        ? liveProducts.map((product) => (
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
                    <span
                      className="material-symbols-outlined text-5xl"
                      aria-hidden="true"
                    >
                      bakery_dining
                    </span>
                  </div>
                )}
              </Link>
              <div className="flex flex-1 flex-col p-5">
                <Link
                  href={`/products/${product.id}`}
                  className="font-bold text-on-surface hover:text-primary"
                >
                  {product.name}
                </Link>
                {product.description && (
                  <p className="mt-2 flex-1 text-sm leading-6 text-on-surface-variant">
                    {product.description}
                  </p>
                )}
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="font-bold tabular-nums text-primary">
                    {formatLKR(product.sellingPrice)}
                    <span className="ml-1 text-xs font-normal text-on-surface-variant">
                      / {product.unit}
                    </span>
                  </span>
                  <span className="rounded-full bg-secondary-container px-3 py-1 text-xs font-bold text-on-secondary-container">
                    Made to order
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleAdd(product)}
                  className="mt-5 inline-flex items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-container"
                >
                  <span
                    className="material-symbols-outlined text-lg"
                    aria-hidden="true"
                  >
                    {addedId === product.id ? "check" : "add_shopping_cart"}
                  </span>
                  {addedId === product.id ? "Added to Cart" : "Add to Cart"}
                </button>
              </div>
            </article>
          ))
        : fallbackFeatured.map((product) => (
            <article
              key={product.name}
              className="flex h-full flex-col overflow-hidden rounded-2xl border border-outline-variant/50 bg-white shadow-sm"
            >
              <Link
                href={`/products/${product.id}`}
                aria-label={`View ${product.name} details`}
                className="block overflow-hidden"
              >
                <Image
                  src={product.image}
                  alt={product.alt}
                  width={1200}
                  height={900}
                  className="h-52 w-full object-cover transition-transform duration-300 hover:scale-105 sm:h-56"
                />
              </Link>
              <div className="flex flex-1 flex-col p-5">
                <Link
                  href={`/products/${product.id}`}
                  className="font-bold text-on-surface hover:text-primary"
                >
                  {product.name}
                </Link>
                <p className="mt-2 flex-1 text-sm leading-6 text-on-surface-variant">
                  {product.description}
                </p>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="font-bold tabular-nums text-primary">
                    {formatLKR(product.price)}
                  </span>
                  <span className="rounded-full bg-secondary-container px-3 py-1 text-xs font-bold text-on-secondary-container">
                    {product.availability}
                  </span>
                </div>
                <Link
                  href={`/products/${product.id}`}
                  className="mt-5 inline-flex items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-container"
                >
                  <span
                    className="material-symbols-outlined text-lg"
                    aria-hidden="true"
                  >
                    restaurant_menu
                  </span>
                  View in Menu
                </Link>
              </div>
            </article>
          ))}
    </div>
  );
}
