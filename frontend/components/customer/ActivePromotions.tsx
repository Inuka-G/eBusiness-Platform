"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getActivePromotions } from "@/lib/api/promotions";
import { formatLKR } from "@/lib/utils/currency";
import type { Promotion } from "@/types/promotion";

const dateFormatter = new Intl.DateTimeFormat("en-LK", {
  dateStyle: "medium",
  timeZone: "Asia/Colombo",
});

export default function ActivePromotions() {
  const [promotions, setPromotions] = useState<Promotion[]>([]);

  useEffect(() => {
    let active = true;
    void getActivePromotions()
      .then((items) => { if (active) setPromotions(items); })
      .catch(() => { if (active) setPromotions([]); });
    return () => { active = false; };
  }, []);

  if (promotions.length === 0) return null;

  return (
    <section aria-labelledby="active-offers-heading" className="border-y border-[#E9DCCB] bg-[#F8F3EA]">
      <div className="mx-auto max-w-7xl px-4 pt-12 pb-8 sm:px-6 lg:px-8 lg:pt-14 lg:pb-10">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-primary">
              <span className="material-symbols-outlined text-base" aria-hidden="true">auto_awesome</span>
              Fresh from our kitchen
            </p>
            <h2 id="active-offers-heading" className="mt-2 font-headline text-3xl font-bold text-on-surface sm:text-4xl">A little something special</h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-on-surface-variant">Seasonal treats and thoughtful offers, made with the same care as everything in our kitchen.</p>
          </div>
          <Link href="/products" className="inline-flex items-center gap-2 rounded-full border border-[#D9B8A5] bg-white/70 px-4 py-2.5 text-sm font-bold text-primary transition-colors hover:bg-white">
            Browse the menu
            <span className="material-symbols-outlined text-lg" aria-hidden="true">arrow_forward</span>
          </Link>
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          {promotions.map((promotion) => {
            const offerHeadline = promotion.offerType === "BUY_ONE_GET_ONE"
              ? "Buy 1, Get 1"
              : promotion.offerType === "FREE_DELIVERY"
                ? "Free delivery"
                : promotion.offerType === "CUSTOM"
                  ? "Special offer"
                  : promotion.discountType === "PERCENTAGE"
                    ? `${promotion.discountValue}%`
                    : formatLKR(promotion.discountValue);
            const message = `Hi Hasi, I would like to ask about the offer: ${promotion.title}${promotion.code ? ` (code ${promotion.code})` : ""}.`;
            const whatsappUrl = `https://wa.me/94714688862?text=${encodeURIComponent(message)}`;
            return (
              <article key={promotion.id} className="relative grid overflow-hidden rounded-2xl border border-[#E8D9C9] bg-[#FFFDFA] shadow-[0_12px_35px_rgba(91,58,37,0.08)] transition-shadow hover:shadow-[0_16px_42px_rgba(91,58,37,0.13)] sm:grid-cols-[150px_minmax(0,1fr)]">
                <div className="flex items-center justify-center gap-2 border-b border-[#E8D9C9] bg-[#F1E7D7] px-5 py-5 text-center sm:flex-col sm:border-b-0 sm:border-r">
                  <span className={`font-headline font-bold leading-tight text-primary ${promotion.offerType === "DISCOUNT" ? "text-4xl" : "text-2xl"}`}>{offerHeadline}</span>
                  {promotion.offerType === "DISCOUNT" && <span className="text-xs font-extrabold uppercase tracking-[0.16em] text-tertiary">off</span>}
                </div>
                <div className="flex min-w-0 flex-col justify-between gap-5 p-5 sm:p-6">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-tertiary">A special offer</p>
                    <h3 className="mt-1 font-headline text-2xl font-bold text-on-surface">{promotion.title}</h3>
                    {promotion.description && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-on-surface-variant">{promotion.description}</p>}
                    <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-on-surface-variant">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-base text-tertiary" aria-hidden="true">calendar_month</span>
                        {dateFormatter.format(new Date(promotion.startDate))} – {dateFormatter.format(new Date(promotion.endDate))}
                      </span>
                      {promotion.minOrderAmount !== null && <span>Minimum order {formatLKR(promotion.minOrderAmount)}</span>}
                    </div>
                    {promotion.code && <p className="mt-3 text-sm text-on-surface-variant">Mention code <span className="rounded-md border border-dashed border-[#D9B8A5] bg-[#F8F3EA] px-2 py-1 font-mono font-bold tracking-wide text-primary">{promotion.code}</span></p>}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEE3D8] pt-4">
                    <p className="text-xs text-on-surface-variant">Ask us how to enjoy this offer.</p>
                    <a href={whatsappUrl} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#87341E]">
                      <span className="material-symbols-outlined text-lg" aria-hidden="true">chat</span>
                      Ask on WhatsApp
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
