"use client";

import Link from "next/link";
import { useCart } from "@/components/cart/CartProvider";
import { formatLKR } from "@/lib/utils/currency";

export default function CartPage() {
  const { items, itemCount, subtotal, setQuantity, removeItem } = useCart();

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-sm font-bold uppercase tracking-[0.16em] text-primary">
          Your order
        </p>
        <h1 className="font-headline text-4xl font-bold text-on-surface">
          Shopping cart
        </h1>
        <p className="text-on-surface-variant">
          Review your treats and quantities before adding delivery details.
        </p>
      </header>

      {items.length === 0 ? (
        <section className="rounded-2xl border border-outline-variant/60 bg-surface-container-lowest px-6 py-16 text-center shadow-sm">
          <span className="material-symbols-outlined text-5xl text-primary/70">
            shopping_basket
          </span>
          <h2 className="mt-4 font-headline text-2xl font-bold text-on-surface">
            Your cart is empty
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-on-surface-variant">
            Browse the catalogue and add the cakes or treats you would like to
            order.
          </p>
          <Link
            href="/products"
            className="mt-6 inline-flex rounded-lg bg-primary px-5 py-3 text-sm font-bold text-white transition hover:bg-primary-container"
          >
            Browse products
          </Link>
        </section>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section
            aria-label="Items in your cart"
            className="overflow-hidden rounded-2xl border border-outline-variant/60 bg-surface-container-lowest shadow-sm"
          >
            <ul className="divide-y divide-outline-variant/40">
              {items.map((item) => (
                <li
                  key={item.productId}
                  className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-4">
                    {item.imageUrl ? (
                      // Product images are supplied by the catalogue API.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.imageUrl}
                        alt=""
                        className="h-20 w-20 rounded-xl bg-surface-container object-cover"
                      />
                    ) : (
                      <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-surface-container text-primary">
                        <span className="material-symbols-outlined text-3xl">
                          bakery_dining
                        </span>
                      </div>
                    )}
                    <div className="min-w-0">
                      <h2 className="truncate font-bold text-on-surface">
                        {item.name}
                      </h2>
                      <p className="mt-1 text-sm text-on-surface-variant">
                        {formatLKR(item.unitPrice)} / {item.unit || "unit"}
                      </p>
                      <button
                        type="button"
                        onClick={() => removeItem(item.productId)}
                        className="mt-2 text-sm font-bold text-primary underline-offset-4 hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-6 sm:justify-end">
                    <div className="inline-flex items-center rounded-lg border border-outline-variant/70">
                      <button
                        type="button"
                        aria-label={`Decrease quantity of ${item.name}`}
                        onClick={() => setQuantity(item.productId, item.quantity - 1)}
                        className="h-10 w-10 text-lg text-on-surface-variant hover:bg-surface-container"
                      >
                        −
                      </button>
                      <span className="min-w-9 text-center text-sm font-bold">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase quantity of ${item.name}`}
                        onClick={() => setQuantity(item.productId, item.quantity + 1)}
                        className="h-10 w-10 text-lg text-on-surface-variant hover:bg-surface-container"
                      >
                        +
                      </button>
                    </div>
                    <p className="w-28 text-right font-bold text-on-surface">
                      {formatLKR(item.unitPrice * item.quantity)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <aside className="h-fit rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-6 shadow-sm">
            <h2 className="font-headline text-2xl font-bold text-on-surface">
              Order summary
            </h2>
            <div className="mt-5 flex justify-between text-sm text-on-surface-variant">
              <span>Items ({itemCount})</span>
              <span>{formatLKR(subtotal)}</span>
            </div>
            <div className="mt-3 flex justify-between text-sm text-on-surface-variant">
              <span>Delivery</span>
              <span>Calculated next</span>
            </div>
            <div className="my-5 border-t border-outline-variant/50" />
            <div className="flex justify-between font-bold text-on-surface">
              <span>Subtotal</span>
              <span>{formatLKR(subtotal)}</span>
            </div>
            <p className="mt-3 text-xs leading-5 text-on-surface-variant">
              Final availability, delivery charges and total will be confirmed
              during checkout.
            </p>
            <Link
              href="/checkout/details"
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 py-3 text-sm font-bold text-white transition hover:bg-primary-container"
            >
              Proceed to Checkout
              <span className="material-symbols-outlined text-lg">arrow_forward</span>
            </Link>
          </aside>
        </div>
      )}
    </div>
  );
}
