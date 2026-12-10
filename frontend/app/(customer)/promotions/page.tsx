import ActivePromotions from "@/components/customer/ActivePromotions";

export const instant = false;

export default function CustomerPromotionsPage() {
  return (
    <main className="mx-auto w-full max-w-7xl space-y-5 text-on-surface">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-tertiary">
          From our kitchen
        </p>
        <h1 className="mt-2 font-headline text-4xl font-bold">Current offers</h1>
        <p className="mt-2 text-sm text-on-surface-variant">
          See what Hasi&apos;s Home Made has prepared for you. Ask us about an offer on WhatsApp.
        </p>
      </header>
      <ActivePromotions />
    </main>
  );
}
