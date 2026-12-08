"use client";

import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { catalogueProducts } from "@/data/catalogue-products";
import { getProductById } from "@/lib/api/products";
import { formatLKR } from "@/lib/utils/currency";
import type { CatalogueProduct, Product } from "@/types/product";

export default function ProductDetailClient() {
  const params = useParams<{ id: string }>();
  const productId = typeof params?.id === "string" ? params.id : "";
  const { addItem } = useCart();
  const [product, setProduct] = useState<Product | null>(null);
  const [previewProduct, setPreviewProduct] =
    useState<CatalogueProduct | null>(null);
  const [selectedOptionIndex, setSelectedOptionIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let active = true;
    if (!productId) return;

    getProductById(productId)
      .then((data) => {
        if (active) {
          setProduct(data);
          setPreviewProduct(null);
          setNotFound(false);
        }
      })
      .catch(() => {
        if (!active) return;
        const fallback =
          catalogueProducts.find((item) => item.id === productId) ?? null;
        if (fallback) {
          setPreviewProduct(fallback);
          setNotFound(false);
        } else {
          setNotFound(true);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [productId]);

  const updateQuantity = (next: number) => {
    if (!Number.isFinite(next)) return;
    setQuantity(Math.min(50, Math.max(1, Math.floor(next))));
  };

  const handleAddToCart = () => {
    if (!product) return;
    addItem(product, quantity);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1800);
  };

  if (loading) {
    return (
      <div className="space-y-6 py-4">
        <Link
          href="/products"
          className="inline-flex items-center gap-1.5 text-sm font-bold text-on-surface-variant hover:text-primary"
        >
          <span className="material-symbols-outlined text-lg" aria-hidden="true">
            arrow_back
          </span>
          Back to Menu
        </Link>
        <div className="rounded-2xl border border-outline-variant/50 bg-surface-container-lowest p-12 text-center text-sm text-on-surface-variant">
          Loading product details...
        </div>
      </div>
    );
  }

  if (notFound || (!product && !previewProduct)) {
    return (
      <div className="space-y-6 py-4">
        <Link
          href="/products"
          className="inline-flex items-center gap-1.5 text-sm font-bold text-on-surface-variant hover:text-primary"
        >
          <span className="material-symbols-outlined text-lg" aria-hidden="true">
            arrow_back
          </span>
          Back to Menu
        </Link>
        <div className="rounded-2xl border border-outline-variant/60 bg-surface-container-lowest px-6 py-16 text-center shadow-sm">
          <span
            className="material-symbols-outlined text-5xl text-tertiary"
            aria-hidden="true"
          >
            bakery_dining
          </span>
          <h1 className="mt-4 font-headline text-3xl font-bold text-on-surface">
            Product not found
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-on-surface-variant">
            This item may no longer be available on our menu. Explore our other
            freshly prepared homemade items.
          </p>
          <Link
            href="/products"
            className="mt-6 inline-flex rounded-full bg-primary px-6 py-3 text-sm font-bold text-white transition hover:bg-primary-container"
          >
            Browse Full Menu
          </Link>
        </div>
      </div>
    );
  }

  if (product) {
    const lineTotal = product.sellingPrice * quantity;
    const isAvailable = product.isAvailable !== false;
    const quoteOnly = product.isCustomizable && product.sellingPrice === 0;

    return (
      <div className="space-y-6 py-2">
        <Link
          href="/products"
          className="inline-flex w-fit items-center gap-1.5 text-sm font-bold text-on-surface-variant transition-colors hover:text-primary"
        >
          <span className="material-symbols-outlined text-lg" aria-hidden="true">
            arrow_back
          </span>
          Back to Menu
        </Link>

        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-outline-variant/50 bg-surface-container-lowest shadow-sm">
              {product.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={product.imageUrl}
                  alt={product.name}
                  className="h-80 w-full object-cover sm:h-96 lg:h-[460px]"
                />
              ) : (
                <div className="flex h-80 items-center justify-center bg-surface-container-low text-primary/60 sm:h-96 lg:h-[460px]">
                  <span
                    className="material-symbols-outlined text-7xl"
                    aria-hidden="true"
                  >
                    bakery_dining
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-6 lg:col-span-6">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-[0.14em] text-tertiary">
                  {product.category}
                </span>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    isAvailable
                      ? "bg-secondary-container text-on-secondary-container"
                      : "bg-error-container text-error"
                  }`}
                >
                  {isAvailable ? "Available Today" : "Currently Unavailable"}
                </span>
                {product.isCustomizable && (
                  <span className="rounded-full bg-surface-variant px-3 py-1 text-xs font-bold text-on-surface-variant">
                    Customisable
                  </span>
                )}
              </div>

              <h1 className="font-headline text-3xl font-bold text-on-surface sm:text-4xl">
                {product.name}
              </h1>
              <p className="text-xl font-bold tabular-nums text-primary">
                {quoteOnly ? "Request a quotation" : <>{formatLKR(product.sellingPrice)}<span className="ml-1.5 text-sm font-normal text-on-surface-variant">/ {product.unit}</span></>}
              </p>
            </div>

            {product.description && product.category !== "Cakes" && (
              <p className="max-w-prose text-base leading-7 text-on-surface-variant">
                {product.description}
              </p>
            )}

            {!quoteOnly && <div className="flex flex-col gap-4 border-t border-outline-variant/40 pt-5 sm:flex-row sm:items-center">
              <div
                role="group"
                aria-label="Quantity selector"
                className="inline-flex items-center gap-3"
              >
                <span className="text-xs font-bold uppercase tracking-wider text-on-surface">
                  Quantity
                </span>
                <div className="inline-flex items-center rounded-full border border-outline-variant bg-surface-container-lowest p-1">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => updateQuantity(quantity - 1)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full text-on-surface transition-colors hover:bg-surface-container-low"
                  >
                    <span
                      className="material-symbols-outlined text-lg"
                      aria-hidden="true"
                    >
                      remove
                    </span>
                  </button>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={50}
                    step={1}
                    value={quantity}
                    onChange={(event) =>
                      updateQuantity(Number(event.target.value))
                    }
                    aria-label="Quantity"
                    className="w-12 border-0 bg-transparent p-0 text-center text-base font-bold tabular-nums text-on-surface focus:ring-0"
                  />
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => updateQuantity(quantity + 1)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full text-on-surface transition-colors hover:bg-surface-container-low"
                  >
                    <span
                      className="material-symbols-outlined text-lg"
                      aria-hidden="true"
                    >
                      add
                    </span>
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={!isAvailable}
                onClick={handleAddToCart}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-primary px-7 py-3.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span
                  className="material-symbols-outlined text-xl"
                  aria-hidden="true"
                >
                  {added ? "check" : "add_shopping_cart"}
                </span>
                <span className="tabular-nums">
                  {added
                    ? "Added to Cart"
                    : `Add to Cart · ${formatLKR(lineTotal)}`}
                </span>
              </button>
            </div>}

            {added && (
              <div className="flex items-center justify-between rounded-xl border border-secondary/30 bg-secondary-container/40 px-4 py-3 text-sm font-bold text-secondary">
                <span>Added {quantity} to your shopping cart.</span>
                <Link href="/cart" className="underline hover:text-primary">
                  View Cart →
                </Link>
              </div>
            )}

            {product.isCustomizable && (
              <Link
                href="/custom-order"
                className="inline-flex w-fit items-center gap-2 rounded-full border border-outline-variant bg-surface-container-lowest px-5 py-2.5 text-sm font-bold text-primary transition-colors hover:bg-surface-container-low"
              >
                <span
                  className="material-symbols-outlined text-lg"
                  aria-hidden="true"
                >
                  cake
                </span>
                Need a custom size or flavour? Request a Custom Order
              </Link>
            )}

            <div className="flex items-start gap-3 rounded-xl border border-outline-variant/50 bg-surface-container-low p-4">
              <span
                className="material-symbols-outlined mt-0.5 shrink-0 text-xl text-secondary"
                aria-hidden="true"
              >
                info
              </span>
              <p className="text-sm leading-6 text-on-surface-variant">
                Prepared fresh in our Dalugama kitchen. Standard orders are
                reviewed by Hasi before final confirmation so we can guarantee
                exact delivery timing.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Preview fallback when live catalogue API is unavailable
  const activePreview = previewProduct!;
  const activeOption = activePreview.options[selectedOptionIndex];
  const displayPrice = activeOption
    ? formatLKR(activeOption.price * quantity)
    : "Request a quotation";

  return (
    <div className="space-y-6 py-2">
      <Link
        href="/products"
        className="inline-flex w-fit items-center gap-1.5 text-sm font-bold text-on-surface-variant transition-colors hover:text-primary"
      >
        <span className="material-symbols-outlined text-lg" aria-hidden="true">
          arrow_back
        </span>
        Back to Menu
      </Link>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <div className="relative h-80 overflow-hidden rounded-2xl border border-outline-variant/50 bg-surface-container-lowest shadow-sm sm:h-96 lg:h-[460px]">
            {activePreview.image ? (
              <Image
                src={activePreview.image}
                alt={activePreview.imageAlt ?? activePreview.name}
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover"
                style={{
                  objectPosition: activePreview.imagePosition ?? "center",
                }}
              />
            ) : (
              <div className="flex h-full items-center justify-center bg-surface-container-low text-primary/50">
                <span
                  className="material-symbols-outlined text-7xl"
                  aria-hidden="true"
                >
                  restaurant
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-6 lg:col-span-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-[0.14em] text-tertiary">
                {activePreview.category}
              </span>
              <span className="rounded-full bg-secondary-container px-3 py-1 text-xs font-bold text-on-secondary-container">
                Made to Order
              </span>
            </div>
            <h1 className="font-headline text-3xl font-bold text-on-surface sm:text-4xl">
              {activePreview.name}
            </h1>
            <p className="text-xl font-bold tabular-nums text-primary">
              {activeOption ? formatLKR(activeOption.price) : "Request a quotation"}
            </p>
          </div>

          <p className="max-w-prose text-base leading-7 text-on-surface-variant">
            {activePreview.description}
          </p>

          {activePreview.options.length > 0 && (
            <div className="space-y-2">
              <span className="block text-sm font-bold text-on-surface">
                Available Options
              </span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {activePreview.options.map((option, index) => (
                  <button
                    key={option.label}
                    type="button"
                    onClick={() => setSelectedOptionIndex(index)}
                    className={`rounded-xl border p-3 text-left transition-colors ${
                      selectedOptionIndex === index
                        ? "border-2 border-primary bg-surface-container-lowest"
                        : "border-outline-variant bg-surface-container-lowest hover:border-primary"
                    }`}
                  >
                    <span className="block text-sm font-bold text-on-surface">
                      {option.label}
                    </span>
                    <span className="mt-0.5 block text-sm tabular-nums text-primary">
                      {formatLKR(option.price)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-4 border-t border-outline-variant/40 pt-5 sm:flex-row sm:items-center">
            {activeOption && (
              <div
                role="group"
                aria-label="Quantity selector"
                className="inline-flex items-center gap-3"
              >
                <span className="text-xs font-bold uppercase tracking-wider text-on-surface">
                  Quantity
                </span>
                <div className="inline-flex items-center rounded-full border border-outline-variant bg-surface-container-lowest p-1">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => updateQuantity(quantity - 1)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full text-on-surface transition-colors hover:bg-surface-container-low"
                  >
                    <span
                      className="material-symbols-outlined text-lg"
                      aria-hidden="true"
                    >
                      remove
                    </span>
                  </button>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={50}
                    step={1}
                    value={quantity}
                    onChange={(event) =>
                      updateQuantity(Number(event.target.value))
                    }
                    aria-label="Quantity"
                    className="w-12 border-0 bg-transparent p-0 text-center text-base font-bold tabular-nums text-on-surface focus:ring-0"
                  />
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => updateQuantity(quantity + 1)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full text-on-surface transition-colors hover:bg-surface-container-low"
                  >
                    <span
                      className="material-symbols-outlined text-lg"
                      aria-hidden="true"
                    >
                      add
                    </span>
                  </button>
                </div>
              </div>
            )}

            <Link
              href="/custom-order"
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-primary px-7 py-3.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-primary-container"
            >
              <span
                className="material-symbols-outlined text-xl"
                aria-hidden="true"
              >
                restaurant_menu
              </span>
              <span>
                {activeOption
                  ? `Request Order · ${displayPrice}`
                  : "Request Custom Order"}
              </span>
            </Link>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-outline-variant/50 bg-surface-container-low p-4">
            <span
              className="material-symbols-outlined mt-0.5 shrink-0 text-xl text-secondary"
              aria-hidden="true"
            >
              info
            </span>
            <p className="text-sm leading-6 text-on-surface-variant">
              Prepared fresh in our Dalugama kitchen. Showing preview pricing
              while the live catalogue API is offline.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
