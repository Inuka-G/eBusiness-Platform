"use client";

import Link from "next/link";
import { useCart } from "@/components/cart/CartProvider";

export default function CartLink() {
  const { itemCount } = useCart();

  return (
    <Link
      href="/cart"
      aria-label={`Shopping cart with ${itemCount} ${itemCount === 1 ? "item" : "items"}`}
      className="relative inline-flex items-center gap-2 rounded-full border border-primary/40 bg-surface-container px-4 py-2 text-primary transition hover:bg-primary/5"
    >
      <span className="material-symbols-outlined text-xl" aria-hidden="true">
        shopping_bag
      </span>
      <span className="text-sm font-bold">Cart</span>
      {itemCount > 0 && (
        <span
          role="status"
          className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold tabular-nums text-white"
        >
          {itemCount}
        </span>
      )}
    </Link>
  );
}
