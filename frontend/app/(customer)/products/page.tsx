"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import ProductCard from "@/components/customer/ProductCard";
import {
  catalogueCategories,
  catalogueProducts,
} from "@/data/catalogue-products";
import { getAvailableProducts } from "@/lib/api/products";
import { formatLKR } from "@/lib/utils/currency";
import type { Product } from "@/types/product";

export default function ProductsPage() {
  const [activeCategory, setActiveCategory] = useState("All Items");
  const [search, setSearch] = useState("");
  const [apiProducts, setApiProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiUnavailable, setApiUnavailable] = useState(false);

  useEffect(() => {
    let active = true;
    const requestedCategory = new URLSearchParams(window.location.search).get(
      "category",
    );

    getAvailableProducts()
      .then((data) => {
        if (active) {
          setApiProducts(data);
          setApiUnavailable(false);
        }
      })
      .catch(() => {
        if (active) {
          setApiUnavailable(true);
        }
      })
      .finally(() => {
        if (active) {
          if (requestedCategory) {
            setActiveCategory(requestedCategory);
          }
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const usingLiveCatalogue = apiProducts.length > 0;

  const categories = useMemo(() => {
    if (!usingLiveCatalogue) {
      return catalogueCategories;
    }

    const unique = Array.from(
      new Set(apiProducts.map((product) => product.category).filter(Boolean)),
    );
    return ["All Items", ...unique];
  }, [apiProducts, usingLiveCatalogue]);

  const filteredLiveProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return apiProducts.filter((product) => {
      const matchesCategory =
        (activeCategory === "All Items" && product.category !== "Cakes") ||
        product.category === activeCategory;
      const matchesSearch =
        !query ||
        [product.name, product.category, product.description ?? ""]
          .join(" ")
          .toLowerCase()
          .includes(query);
      return matchesCategory && matchesSearch;
    });
  }, [activeCategory, apiProducts, search]);

  const filteredPreviewProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return catalogueProducts.filter((product) => {
      const matchesCategory =
        (activeCategory === "All Items" && product.category !== "Cakes") ||
        product.category === activeCategory;
      const matchesSearch =
        !query ||
        [
          product.name,
          product.category,
          product.description,
          ...product.options.map((option) => option.label),
        ]
          .join(" ")
          .toLowerCase()
          .includes(query);
      return matchesCategory && matchesSearch;
    });
  }, [activeCategory, search]);

  const itemCount = usingLiveCatalogue
    ? filteredLiveProducts.length
    : filteredPreviewProducts.length;

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-outline-variant/50 bg-surface-container-low p-6 sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-tertiary">
          Hasi&apos;s Home Made
        </p>
        <div className="mt-2 flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <h1 className="font-headline text-4xl font-bold text-on-surface sm:text-5xl">
              Our Homemade Menu
            </h1>
            <p className="mt-3 max-w-2xl text-base leading-7 text-on-surface-variant">
              Browse Hasi&apos;s homemade favourites. No account is needed to
              view our products and prices.
            </p>
          </div>
          <label className="flex w-full items-center gap-2 rounded-full border border-outline-variant bg-white px-4 py-3 md:max-w-sm">
            <span
              className="material-symbols-outlined text-xl text-tertiary"
              aria-hidden="true"
            >
              search
            </span>
            <span className="sr-only">Search the menu</span>
            <input
              className="min-w-0 flex-1 border-0 bg-transparent text-sm outline-none placeholder:text-on-surface-variant/70 focus:ring-0"
              type="search"
              placeholder="Search cutlets, pasta, cakes..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>

        <div
          className="mt-6 flex gap-2 overflow-x-auto pb-1"
          aria-label="Filter by category"
        >
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setActiveCategory(category)}
              aria-pressed={activeCategory === category}
              className={`shrink-0 rounded-full border px-4 py-2 text-sm font-bold transition-colors ${
                activeCategory === category
                  ? "border-primary bg-primary text-white"
                  : "border-outline-variant bg-white text-on-surface-variant hover:border-primary hover:text-primary"
              }`}
            >
              {category}
            </button>
          ))}
        </div>
      </section>

      {!loading && apiUnavailable && (
        <div className="rounded-xl border border-outline-variant bg-surface-container-low px-4 py-3 text-sm text-on-surface-variant">
          Showing menu preview because the live product API is currently
          unavailable. You can still submit a{" "}
          <Link href="/custom-order" className="font-bold text-primary underline">
            custom order request
          </Link>
          .
        </div>
      )}

      <section aria-label="Available products">
        <div className="mb-6 flex items-center justify-between gap-3">
          <h2 className="font-headline text-2xl font-semibold sm:text-3xl">
            {activeCategory === "All Items" ? "Menu Favourites" : activeCategory}
          </h2>
          {!loading && (
            <p className="text-sm text-on-surface-variant">{itemCount} items</p>
          )}
        </div>

        {loading ? (
          <div className="rounded-2xl border border-outline-variant/50 bg-surface-container-lowest p-8 text-center text-sm text-on-surface-variant">
            Loading available products...
          </div>
        ) : usingLiveCatalogue ? (
          filteredLiveProducts.length > 0 ? (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {filteredLiveProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-outline-variant bg-surface-container-low px-6 py-16 text-center">
              <span
                className="material-symbols-outlined text-4xl text-tertiary"
                aria-hidden="true"
              >
                search_off
              </span>
              <h3 className="mt-3 font-headline text-2xl font-semibold">
                No menu items found
              </h3>
              <p className="mt-1 text-sm text-on-surface-variant">
                Try another search or choose a different category.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setActiveCategory("All Items");
                }}
                className="mt-4 rounded-full bg-primary px-5 py-2 text-sm font-bold text-white hover:bg-primary-container"
              >
                Show all items
              </button>
            </div>
          )
        ) : filteredPreviewProducts.length > 0 ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {filteredPreviewProducts.map((product) => (
              <article
                key={product.id}
                className="flex h-full flex-col overflow-hidden rounded-2xl border border-outline-variant/60 bg-white shadow-sm transition-shadow hover:shadow-md"
              >
                <Link href={`/products/${product.id}`} aria-label={`View ${product.name} details`} className="relative block h-52 bg-surface-container-low">
                  {product.image ? (
                    <Image
                      src={product.image}
                      alt={product.imageAlt ?? product.name}
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      className="object-cover"
                      style={{ objectPosition: product.imagePosition ?? "center" }}
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-primary/50">
                      <span
                        className="material-symbols-outlined text-5xl"
                        aria-hidden="true"
                      >
                        restaurant
                      </span>
                    </div>
                  )}
                </Link>
                <div className="flex flex-1 flex-col p-4">
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-tertiary">
                    {product.category}
                  </span>
                  <h3 className="mt-1 font-headline text-xl font-semibold">
                    <Link href={`/products/${product.id}`} className="hover:text-primary">
                      {product.name}
                    </Link>
                  </h3>
                  {product.category !== "Cakes" && (
                    <p className="mt-1 min-h-10 text-sm leading-5 text-on-surface-variant">
                      {product.description}
                    </p>
                  )}
                  <div className="mt-4 space-y-2 border-t border-outline-variant/50 pt-3">
                    {product.options.map((option) => (
                      <div
                        key={option.label}
                        className="flex items-center justify-between gap-3 text-sm"
                      >
                        <span className="text-on-surface-variant">
                          {option.label}
                        </span>
                        <span className="shrink-0 font-bold tabular-nums text-primary">
                          {formatLKR(option.price)}
                        </span>
                      </div>
                    ))}
                    {product.options.length === 0 && (
                      <p className="text-sm font-bold text-primary">
                        Request a quotation
                      </p>
                    )}
                  </div>
                  <div className="mb-4 mt-3">
                    <span className="rounded-full bg-secondary-container px-3 py-1 text-xs font-bold text-on-secondary-container">
                      Made to order
                    </span>
                  </div>
                  <Link
                    href="/custom-order"
                    className="mt-auto inline-flex items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-container"
                  >
                    {product.options.length > 0
                      ? "Request Order / Quote"
                      : "Request Custom Order"}
                  </Link>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-outline-variant bg-surface-container-low px-6 py-16 text-center">
            <span
              className="material-symbols-outlined text-4xl text-tertiary"
              aria-hidden="true"
            >
              search_off
            </span>
            <h3 className="mt-3 font-headline text-2xl font-semibold">
              No menu items found
            </h3>
            <p className="mt-1 text-sm text-on-surface-variant">
              Try another search or choose a different category.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setActiveCategory("All Items");
              }}
              className="mt-4 rounded-full bg-primary px-5 py-2 text-sm font-bold text-white hover:bg-primary-container"
            >
              Show all items
            </button>
          </div>
        )}

        <aside className="mt-8 flex flex-col items-start gap-4 rounded-2xl border border-outline-variant/60 bg-surface-container-low p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-center gap-4">
            <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl">
              <Image
                src="/products/red-velvet-cake.jpeg"
                alt="Custom celebration cake"
                fill
                sizes="64px"
                className="object-cover"
              />
            </div>
            <div>
              <h2 className="font-headline text-xl font-semibold">
                Planning a birthday or family gathering?
              </h2>
              <p className="mt-1 text-sm text-on-surface-variant">
                Request a custom cake or party platter and receive a quotation.
              </p>
            </div>
          </div>
          <Link
            href="/custom-order"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-primary-container"
          >
            Request Custom Order{" "}
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              arrow_forward
            </span>
          </Link>
        </aside>

        <aside className="mt-10 grid gap-4 rounded-2xl border border-outline-variant/60 bg-surface-container-low p-5 sm:grid-cols-3 sm:p-6">
          <div className="flex items-start gap-3">
            <span
              className="material-symbols-outlined text-2xl text-primary"
              aria-hidden="true"
            >
              event_available
            </span>
            <p className="text-sm leading-6">
              <strong className="block">Order ahead</strong>Place your order at
              least 3 days before your event.
            </p>
          </div>
          <div className="flex items-start gap-3">
            <span
              className="material-symbols-outlined text-2xl text-primary"
              aria-hidden="true"
            >
              payments
            </span>
            <p className="text-sm leading-6">
              <strong className="block">Advance payment</strong>A 50% advance
              payment is required.
            </p>
          </div>
          <div className="flex items-start gap-3">
            <span
              className="material-symbols-outlined text-2xl text-primary"
              aria-hidden="true"
            >
              local_shipping
            </span>
            <p className="text-sm leading-6">
              <strong className="block">Delivery</strong>Delivery can be
              arranged; charges apply.
            </p>
          </div>
        </aside>
      </section>
    </div>
  );
}
