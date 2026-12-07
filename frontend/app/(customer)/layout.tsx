import Link from "next/link";
import { Cormorant_Garamond, PT_Sans, PT_Mono } from "next/font/google";
import { CartProvider } from "@/components/cart/CartProvider";
import CartLink from "@/components/cart/CartLink";

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["600", "700"],
});

const ptSans = PT_Sans({
  variable: "--font-pt-sans",
  subsets: ["latin"],
  weight: ["400", "700"],
});

const ptMono = PT_Mono({
  variable: "--font-pt-mono",
  subsets: ["latin"],
  weight: ["400"],
});

export default function CustomerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <CartProvider>
      <div
        className={`${cormorant.variable} ${ptSans.variable} ${ptMono.variable} admin-theme flex min-h-screen flex-col bg-surface text-on-surface`}
      >
      <header className="border-b border-outline-variant/50 bg-surface-container-lowest/90 backdrop-blur-sm">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/15 text-primary">
              <span className="material-symbols-outlined text-2xl">
                bakery_dining
              </span>
            </span>
            <span>
              <span className="block font-headline text-xl font-bold text-on-surface">
                Hasi&apos;s Home Made
              </span>
              <span className="text-xs font-bold text-tertiary">
                Artisanal Homemade Kitchen
              </span>
            </span>
          </Link>

          <nav className="flex items-center gap-4 text-sm font-bold text-on-surface-variant">
            <Link
              href="/products"
              className="rounded-md px-3 py-1.5 transition-colors hover:bg-surface-container hover:text-on-surface"
            >
              Menu
            </Link>
            <CartLink />
            <Link
              href="/login"
              className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-1.5 text-on-surface transition-colors hover:bg-surface-container"
            >
              Account
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        {children}
      </main>

      <footer className="border-t border-outline-variant/40 bg-surface-container-low py-5 text-center text-xs text-on-surface-variant">
        Hasi&apos;s Home Made &bull; Freshly prepared homemade cakes &amp; treats
        &bull; Secured with PayHere
      </footer>
      </div>
    </CartProvider>
  );
}
