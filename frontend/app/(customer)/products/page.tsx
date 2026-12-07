"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  catalogueCategories,
  catalogueProducts,
} from "@/data/catalogue-products";
import { getProducts } from "@/lib/api/products";
import type { CatalogueProduct } from "@/types/product";

const formatLkr = (price: number) =>
  `LKR ${price.toLocaleString("en-LK")}`;

export default function ProductCataloguePage() {
  const [activeCategory, setActiveCategory] = useState("All Items");
  const [search, setSearch] = useState("");
  const [products, setProducts] = useState<CatalogueProduct[]>(catalogueProducts);

  useEffect(() => {
    let isCurrent = true;
    getProducts()
      .then((items) => {
        if (isCurrent && items.length > 0) setProducts(items);
      })
      .catch((error: unknown) => {
        console.warn("Using the local catalogue because the product API is unavailable.", error);
      });

    return () => {
      isCurrent = false;
    };
  }, []);

  const visibleProducts = useMemo(() => {
    const query = search.trim().toLowerCase();

    return products.filter((product) => {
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
  }, [activeCategory, products, search]);

  return (
    <div className="min-h-screen bg-background text-on-surface">
      <header className="sticky top-0 z-30 border-b border-outline-variant/60 bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="Hasi's Home Made home">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
              <span className="material-symbols-outlined" aria-hidden="true">bakery_dining</span>
            </span>
            <span className="flex flex-col">
              <span className="font-headline text-xl font-semibold leading-none">Hasi&apos;s Home Made</span>
              <span className="mt-1 text-xs text-tertiary">Dalugama Family Kitchen</span>
            </span>
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-6 lg:flex">
            <Link href="/" className="text-sm font-bold text-on-surface-variant transition-colors hover:text-primary">Home</Link>
            <Link href="/products" className="border-b-2 border-primary pb-1 text-sm font-bold text-primary">Menu</Link>
            <Link href="/custom-order" className="text-sm font-bold text-on-surface-variant transition-colors hover:text-primary">Custom Orders</Link>
            <Link href="/orders" className="text-sm font-bold text-on-surface-variant transition-colors hover:text-primary">Track Order</Link>
            <Link href="/#our-story" className="text-sm font-bold text-on-surface-variant transition-colors hover:text-primary">Our Story</Link>
            <Link href="/#gallery" className="text-sm font-bold text-on-surface-variant transition-colors hover:text-primary">Gallery</Link>
            <Link href="/#contact" className="text-sm font-bold text-on-surface-variant transition-colors hover:text-primary">Contact</Link>
          </nav>

          <Link href="/cart" aria-label="Shopping cart" className="inline-flex items-center gap-2 rounded-full border border-outline-variant bg-surface-container-low px-4 py-2 transition-colors hover:bg-surface-container">
            <span className="material-symbols-outlined text-xl text-primary" aria-hidden="true">shopping_bag</span>
            <span className="hidden text-sm font-bold sm:inline">Cart</span>
          </Link>
        </div>
      </header>

      <main>
        <section className="bg-surface-container-low">
          <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-tertiary">Hasi&apos;s Home Made</p>
            <div className="mt-2 flex flex-col justify-between gap-5 md:flex-row md:items-end">
              <div>
                <h1 className="font-headline text-4xl font-bold sm:text-5xl">Our Homemade Menu</h1>
                <p className="mt-3 max-w-2xl text-base leading-7 text-on-surface-variant">Browse Hasi&apos;s homemade favourites. No account is needed to view our products and prices.</p>
              </div>
              <label className="flex w-full items-center gap-2 rounded-full border border-outline-variant bg-white px-4 py-3 md:max-w-sm">
                <span className="material-symbols-outlined text-xl text-tertiary" aria-hidden="true">search</span>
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

            <div className="mt-6 flex gap-2 overflow-x-auto pb-2" aria-label="Filter by category">
              {catalogueCategories.map((category) => (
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
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
          <div className="mb-6 flex items-center justify-between gap-3">
            <h2 className="font-headline text-2xl font-semibold sm:text-3xl">
              {activeCategory === "All Items" ? "Menu Favourites" : activeCategory}
            </h2>
            <p className="text-sm text-on-surface-variant">{visibleProducts.length} items</p>
          </div>

          {visibleProducts.length > 0 ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {visibleProducts.map((product) => (
                <article key={product.id} className="flex h-full flex-col overflow-hidden rounded-2xl border border-outline-variant/60 bg-white shadow-sm transition-shadow hover:shadow-md">
                  <div className="relative h-52 bg-surface-container-low">
                    {product.image ? (
                      <Image
                        src={product.image}
                        alt={product.imageAlt ?? product.name}
                        fill
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                        className="object-cover"
                        style={{ objectPosition: product.imagePosition ?? "center" }}
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-primary/50">
                        <span className="material-symbols-outlined text-5xl" aria-hidden="true">restaurant</span>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-tertiary">{product.category}</span>
                    <h3 className="mt-1 font-headline text-xl font-semibold">{product.name}</h3>
                    {product.category !== "Cakes" && (
                      <p className="mt-1 min-h-10 text-sm leading-5 text-on-surface-variant">{product.description}</p>
                    )}
                    <div className="mt-4 space-y-2 border-t border-outline-variant/50 pt-3">
                      {product.options.map((option) => (
                        <div key={option.label} className="flex items-center justify-between gap-3 text-sm">
                          <span className="text-on-surface-variant">{option.label}</span>
                          <span className="shrink-0 font-bold tabular-nums text-primary">{formatLkr(option.price)}</span>
                        </div>
                      ))}
                      {product.options.length === 0 && (
                        <p className="text-sm font-bold text-primary">Request a quotation</p>
                      )}
                    </div>
                    <div className="mt-3">
                      <span className="rounded-full bg-secondary-container px-3 py-1 text-xs font-bold text-on-secondary-container">Made to order</span>
                    </div>
                    {product.options.length > 0 ? (
                      <Link href="/cart" className="mt-auto inline-flex items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-container">
                        <span className="material-symbols-outlined text-lg" aria-hidden="true">add_shopping_cart</span>
                        Add to Cart
                      </Link>
                    ) : (
                      <Link href="/custom-order" className="mt-auto inline-flex items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-container">
                        Request Custom Order
                      </Link>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-outline-variant bg-surface-container-low px-6 py-16 text-center">
              <span className="material-symbols-outlined text-4xl text-tertiary" aria-hidden="true">search_off</span>
              <h3 className="mt-3 font-headline text-2xl font-semibold">No menu items found</h3>
              <p className="mt-1 text-sm text-on-surface-variant">Try another search or choose a different category.</p>
              <button type="button" onClick={() => { setSearch(""); setActiveCategory("All Items"); }} className="mt-4 rounded-full bg-primary px-5 py-2 text-sm font-bold text-white hover:bg-primary-container">Show all items</button>
            </div>
          )}

          <aside className="mt-8 flex flex-col items-start gap-4 rounded-2xl border border-outline-variant/60 bg-surface-container-low p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="flex items-center gap-4">
              <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl">
                <Image src="/products/red-velvet-cake.jpeg" alt="Custom celebration cake" fill sizes="64px" className="object-cover" />
              </div>
              <div>
                <h2 className="font-headline text-xl font-semibold">Planning a birthday or family gathering?</h2>
                <p className="mt-1 text-sm text-on-surface-variant">Request a custom cake or party platter and receive a quotation.</p>
              </div>
            </div>
            <Link href="/custom-order" className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-primary-container">
              Request Custom Order <span className="material-symbols-outlined text-lg" aria-hidden="true">arrow_forward</span>
            </Link>
          </aside>

          <aside className="mt-10 grid gap-4 rounded-2xl border border-outline-variant/60 bg-surface-container-low p-5 sm:grid-cols-3 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-2xl text-primary" aria-hidden="true">event_available</span>
              <p className="text-sm leading-6"><strong className="block">Order ahead</strong>Place your order at least 3 days before your event.</p>
            </div>
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-2xl text-primary" aria-hidden="true">payments</span>
              <p className="text-sm leading-6"><strong className="block">Advance payment</strong>A 50% advance payment is required.</p>
            </div>
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-2xl text-primary" aria-hidden="true">local_shipping</span>
              <p className="text-sm leading-6"><strong className="block">Delivery</strong>Delivery can be arranged; charges apply.</p>
            </div>
          </aside>
        </section>
      </main>

      <footer className="bg-[#32302A] py-9 text-[#F5F0E6]">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 text-sm sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
          <div>
            <h2 className="font-headline text-lg font-semibold">Hasi&apos;s Home Made</h2>
            <p className="mt-2 leading-6 text-white/70">Real food, made like family. Freshly prepared Sri Lankan short eats, dinner packs, pasta, and custom cakes.</p>
          </div>
          <div>
            <h3 className="font-bold">Explore</h3>
            <div className="mt-3 flex flex-col items-start gap-2 text-white/70">
              <Link className="hover:text-white" href="/products">Product Catalogue</Link>
              <Link className="hover:text-white" href="/custom-order">Custom Food Orders</Link>
              <Link className="hover:text-white" href="/orders">View Quotation</Link>
              <Link className="hover:text-white" href="/orders">Track Your Order</Link>
            </div>
          </div>
          <div>
            <h3 className="font-bold">Delivery Areas</h3>
            <p className="mt-3 leading-6 text-white/70">Dalugama · Kiribathgoda · Kadawatha · Kelaniya · Makola</p>
            <p className="mt-2 leading-6 text-white/70">Open Daily: 8:30 AM – 8:30 PM</p>
          </div>
          <div>
            <h3 className="font-bold">Contact Kitchen</h3>
            <div className="mt-3 space-y-2 leading-6 text-white/70">
              <p className="tabular-nums">+94 77 458 9210</p>
              <p>hello@hasishomemade.lk</p>
              <p>No. 42, Temple Road, Dalugama, Kelaniya</p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
