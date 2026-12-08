import Link from "next/link";
import CartLink from "@/components/cart/CartLink";

export default function CustomerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="customer-theme flex min-h-screen flex-col bg-surface text-on-surface">
      <header className="sticky top-0 z-30 border-b border-outline-variant/60 bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex h-[76px] w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2.5"
            aria-label="Hasi's Home Made home"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
              <span className="material-symbols-outlined" aria-hidden="true">
                bakery_dining
              </span>
            </span>
            <span className="flex flex-col">
              <span className="font-headline text-xl font-bold leading-none text-on-surface">
                Hasi&apos;s Home Made
              </span>
              <span className="mt-1 text-xs font-bold text-tertiary">
                Dalugama Family Kitchen
              </span>
            </span>
          </Link>

          <nav
            aria-label="Main navigation"
            className="hidden items-center gap-6 lg:flex"
          >
            <Link
              href="/"
              className="text-sm font-bold text-on-surface-variant transition-colors hover:text-primary"
            >
              Home
            </Link>
            <Link
              href="/products"
              className="text-sm font-bold text-on-surface-variant transition-colors hover:text-primary"
            >
              Menu
            </Link>
            <Link
              href="/custom-order"
              className="text-sm font-bold text-on-surface-variant transition-colors hover:text-primary"
            >
              Custom Orders
            </Link>
            <Link
              href="/orders"
              className="text-sm font-bold text-on-surface-variant transition-colors hover:text-primary"
            >
              Track Order
            </Link>
            <Link
              href="/#our-story"
              className="text-sm font-bold text-on-surface-variant transition-colors hover:text-primary"
            >
              Our Story
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <CartLink />
            <Link
              href="/login"
              className="hidden rounded-full border border-outline-variant bg-surface-container-low px-4 py-2 text-sm font-bold text-on-surface transition-colors hover:bg-surface-container sm:inline-flex"
            >
              Account
            </Link>
            <details className="relative lg:hidden">
              <summary
                aria-label="Open menu"
                className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-full bg-surface-container-low"
              >
                <span className="material-symbols-outlined" aria-hidden="true">
                  menu
                </span>
              </summary>
              <nav
                aria-label="Mobile navigation"
                className="absolute right-0 top-12 flex w-56 flex-col gap-1 rounded-xl border border-outline-variant bg-white p-3 shadow-lg"
              >
                <Link
                  className="rounded-lg px-3 py-2 text-sm hover:bg-surface-container-low"
                  href="/"
                >
                  Home
                </Link>
                <Link
                  className="rounded-lg px-3 py-2 text-sm hover:bg-surface-container-low"
                  href="/products"
                >
                  Menu
                </Link>
                <Link
                  className="rounded-lg px-3 py-2 text-sm hover:bg-surface-container-low"
                  href="/custom-order"
                >
                  Custom Orders
                </Link>
                <Link
                  className="rounded-lg px-3 py-2 text-sm hover:bg-surface-container-low"
                  href="/orders"
                >
                  Track Order
                </Link>
                <Link
                  className="rounded-lg px-3 py-2 text-sm hover:bg-surface-container-low"
                  href="/login"
                >
                  Account
                </Link>
              </nav>
            </details>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        {children}
      </main>

      <footer className="bg-[#32302A] py-9 text-[#F5F0E6]">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 text-sm sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
          <div>
            <h2 className="font-headline text-lg font-semibold">
              Hasi&apos;s Home Made
            </h2>
            <p className="mt-2 leading-6 text-white/70">
              Real food, made like family. Freshly prepared Sri Lankan short
              eats, dinner packs, pasta, and custom cakes.
            </p>
          </div>
          <div>
            <h3 className="font-bold">Explore</h3>
            <div className="mt-3 flex flex-col items-start gap-2 text-white/70">
              <Link className="hover:text-white" href="/products">
                Product Catalogue
              </Link>
              <Link className="hover:text-white" href="/custom-order">
                Custom Food Orders
              </Link>
              <Link className="hover:text-white" href="/orders">
                View Quotation
              </Link>
              <Link className="hover:text-white" href="/orders">
                Track Your Order
              </Link>
            </div>
          </div>
          <div>
            <h3 className="font-bold">Delivery Areas</h3>
            <p className="mt-3 leading-6 text-white/70">
              Dalugama · Kiribathgoda · Kadawatha · Kelaniya · Makola
            </p>
            <p className="mt-2 leading-6 text-white/70">
              Open Daily: 8:30 AM – 8:30 PM
            </p>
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
