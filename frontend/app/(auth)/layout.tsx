import Link from "next/link";
import { Cormorant_Garamond, PT_Sans } from "next/font/google";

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

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      className={`${cormorant.variable} ${ptSans.variable} admin-theme flex min-h-screen flex-col justify-between bg-surface px-4 py-8 sm:px-6`}
    >
      <header className="mx-auto flex w-full max-w-md items-center justify-between">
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
              Artisanal Kitchen
            </span>
          </span>
        </Link>
      </header>

      <main className="mx-auto my-8 w-full max-w-md">{children}</main>

      <footer className="mx-auto w-full max-w-md text-center text-xs text-on-surface-variant">
        Freshly prepared homemade treats &bull; Secure Firebase Authentication
      </footer>
    </div>
  );
}
