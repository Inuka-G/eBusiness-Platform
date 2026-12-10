"use client";

import { useEffect, useState } from "react";
import { getGoogleReviews } from "@/lib/api/reviews";
import type { GoogleReviewItem, GoogleReviewsSummary } from "@/types/review";

const FALLBACK_GOOGLE_MAPS_URL =
  "https://www.google.com/maps/search/?api=1&query=Hasi%27s+Home+Made+Kelaniya";

const FALLBACK_REVIEWS: GoogleReviewsSummary = {
  businessName: "Hasi's Home Made",
  locationLabel: "Dalugama, Kelaniya",
  rating: 5.0,
  totalReviews: 24,
  googleMapsUrl: FALLBACK_GOOGLE_MAPS_URL,
  writeReviewUrl: FALLBACK_GOOGLE_MAPS_URL,
  source: "curated",
  reviews: [
    {
      id: "curated-1",
      authorName: "Kasaun Perera",
      authorLocation: "Kiribathgoda",
      rating: 5,
      relativeTimeDescription: "2 weeks ago",
      text: "The short eats were fresh and tasty, and everyone enjoyed them at our family tea. You can really taste that everything is prepared fresh in a clean home kitchen.",
      orderHighlight: "Short Eats Platter",
      isLocalGuide: true,
    },
    {
      id: "curated-2",
      authorName: "Heshi Dias",
      authorLocation: "Dalugama",
      rating: 5,
      relativeTimeDescription: "1 month ago",
      text: "Hasi made a lovely cake for our celebration and helped us choose a design that suited the occasion. Transparent pricing and genuinely homemade flavour.",
      orderHighlight: "Custom Cake",
      isLocalGuide: true,
    },
    {
      id: "curated-3",
      authorName: "Shevan Yenuk",
      authorLocation: "Kadawatha",
      rating: 5,
      relativeTimeDescription: "1 month ago",
      text: "The dinner pack was generous and well prepared. It made planning a family meal easy, and the PickMe Flash delivery arrived right on time.",
      orderHighlight: "Dinner Packs",
    },
    {
      id: "curated-4",
      authorName: "Nethmi Jayawardena",
      authorLocation: "Kelaniya",
      rating: 5,
      relativeTimeDescription: "2 months ago",
      text: "Ordered the creamy chicken pasta and rainbow sandwiches for a small office gathering. Everything was neatly packed, warm, and finished within minutes.",
      orderHighlight: "Pasta & Sandwiches",
      isLocalGuide: true,
    },
    {
      id: "curated-5",
      authorName: "Ravindu Fernando",
      authorLocation: "Makola",
      rating: 5,
      relativeTimeDescription: "2 months ago",
      text: "Best fish cutlets and crispy rolls around Dalugama. Friendly communication from Hasi when confirming the order and great value for money.",
      orderHighlight: "Tea-Time Short Eats",
    },
    {
      id: "curated-6",
      authorName: "Dilani Wickramasinghe",
      authorLocation: "Kiribathgoda",
      rating: 5,
      relativeTimeDescription: "3 months ago",
      text: "We booked a custom birthday cake and snack box together. Both looked wonderful and tasted even better—not overly sweet, just proper home baking.",
      orderHighlight: "Red Velvet Cake",
      isLocalGuide: true,
    },
  ],
};

const AVATAR_TONES = [
  "bg-[#FCE8E2] text-[#983920]",
  "bg-[#E3EEDB] text-[#435538]",
  "bg-[#F4E8DF] text-[#73503D]",
  "bg-[#E8ECF7] text-[#35538A]",
];

function GoogleGLogo({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

function StarRow({
  rating,
  sizeClass = "h-4 w-4",
}: {
  rating: number;
  sizeClass?: string;
}) {
  const rounded = Math.round(rating);
  return (
    <div
      className="inline-flex items-center gap-0.5"
      aria-label={`${rating} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <svg
          key={star}
          viewBox="0 0 20 20"
          className={`${sizeClass} ${
            star <= rounded ? "text-[#FBBC04]" : "text-outline-variant/60"
          }`}
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
        </svg>
      ))}
    </div>
  );
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "H";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function ReviewCard({
  review,
  index,
}: {
  review: GoogleReviewItem;
  index: number;
}) {
  const tone = AVATAR_TONES[index % AVATAR_TONES.length];

  return (
    <article className="flex h-full flex-col justify-between gap-4 rounded-2xl border border-outline-variant/50 bg-white p-6 shadow-sm transition-shadow hover:shadow-md">
      <div className="flex flex-col gap-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="relative shrink-0">
              {review.authorPhotoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={review.authorPhotoUrl}
                  alt={review.authorName}
                  referrerPolicy="no-referrer"
                  className="h-11 w-11 rounded-full object-cover"
                />
              ) : (
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-full text-sm font-bold ${tone}`}
                  aria-hidden="true"
                >
                  {getInitials(review.authorName)}
                </div>
              )}
              <span className="absolute -bottom-0.5 -right-0.5 flex h-4.5 w-4.5 items-center justify-center rounded-full border border-outline-variant/40 bg-white shadow-xs">
                <GoogleGLogo className="h-3 w-3" />
              </span>
            </div>

            <div className="min-w-0">
              {review.authorUrl ? (
                <a
                  href={review.authorUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block truncate text-sm font-bold text-on-surface hover:text-primary hover:underline"
                >
                  {review.authorName}
                </a>
              ) : (
                <p className="truncate text-sm font-bold text-on-surface">
                  {review.authorName}
                </p>
              )}
              <p className="mt-0.5 text-xs text-tertiary">
                {[
                  review.isLocalGuide ? "Local Guide" : null,
                  review.authorLocation,
                  review.relativeTimeDescription,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          </div>

          <span
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-outline-variant/50 bg-surface-container-low px-2.5 py-1 text-[11px] font-semibold text-on-surface-variant"
            title="Google Review"
          >
            <GoogleGLogo className="h-3.5 w-3.5" />
            Google
          </span>
        </div>

        <StarRow rating={review.rating} />

        <p className="text-sm leading-6 text-on-surface sm:text-[15px] sm:leading-7">
          “{review.text}”
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant/50 pt-3">
        {review.orderHighlight ? (
          <span className="rounded-full bg-surface-container-low px-3 py-1 text-xs font-semibold text-tertiary">
            {review.orderHighlight}
          </span>
        ) : (
          <span className="text-xs font-medium text-tertiary">
            Verified Google customer
          </span>
        )}
        <span className="inline-flex items-center gap-1 text-xs font-medium text-secondary">
          <span className="material-symbols-outlined text-sm" aria-hidden="true">
            verified
          </span>
          Posted on Google
        </span>
      </div>
    </article>
  );
}

export default function GoogleReviews() {
  const [summary, setSummary] = useState<GoogleReviewsSummary>(FALLBACK_REVIEWS);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let active = true;
    getGoogleReviews()
      .then((data) => {
        if (active && data && Array.isArray(data.reviews) && data.reviews.length > 0) {
          setSummary(data);
        }
      })
      .catch(() => {
        // Keep the built-in curated reviews visible when the API is unavailable.
      });

    return () => {
      active = false;
    };
  }, []);

  const visibleReviews = showAll
    ? summary.reviews
    : summary.reviews.slice(0, 3);
  const hasMore = summary.reviews.length > 3;

  return (
    <section
      id="google-reviews"
      className="border-t border-outline-variant/50 bg-surface-container-low py-12 lg:py-16"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto mb-8 max-w-2xl text-center">
          <p className="inline-flex items-center gap-2 rounded-full border border-outline-variant/60 bg-white px-3.5 py-1 text-xs font-bold uppercase tracking-[0.14em] text-tertiary shadow-xs">
            <GoogleGLogo className="h-3.5 w-3.5" />
            Google Reviews
          </p>
          <h2 className="mt-3 font-headline text-3xl font-bold sm:text-4xl">
            Loved by Neighbours on Google
          </h2>
          <p className="mt-2 text-sm text-on-surface-variant">
            Honest feedback from families and local teams across Dalugama,
            Kelaniya, Kiribathgoda, and Kadawatha.
          </p>
        </div>

        <div className="mb-7 flex flex-col justify-between gap-5 rounded-2xl border border-outline-variant/50 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:p-6">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-outline-variant/50 bg-surface-container-low">
              <GoogleGLogo className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-headline text-xl font-bold text-on-surface">
                  {summary.businessName}
                </span>
                <span className="rounded-full bg-secondary-container px-2.5 py-0.5 text-xs font-bold text-on-secondary-container">
                  {summary.locationLabel}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                <span className="text-2xl font-bold tabular-nums leading-none text-on-surface">
                  {summary.rating.toFixed(1)}
                </span>
                <StarRow rating={summary.rating} sizeClass="h-4.5 w-4.5" />
                <span className="text-sm text-on-surface-variant">
                  Based on{" "}
                  <strong className="font-semibold text-on-surface">
                    {summary.totalReviews}
                  </strong>{" "}
                  Google reviews
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={summary.googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-low px-4 py-2.5 text-sm font-bold text-on-surface transition-colors hover:bg-surface-container"
            >
              View on Google
              <span
                className="material-symbols-outlined text-base"
                aria-hidden="true"
              >
                open_in_new
              </span>
            </a>
            <a
              href={summary.writeReviewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-primary-container"
            >
              <span
                className="material-symbols-outlined text-base"
                aria-hidden="true"
              >
                rate_review
              </span>
              Review us on Google
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {visibleReviews.map((review, index) => (
            <ReviewCard key={review.id} review={review} index={index} />
          ))}
        </div>

        {hasMore && (
          <div className="mt-7 flex justify-center">
            <button
              type="button"
              onClick={() => setShowAll((current) => !current)}
              className="inline-flex items-center gap-2 rounded-full border border-outline-variant bg-white px-5 py-2.5 text-sm font-bold text-primary shadow-xs transition-colors hover:bg-surface-container"
            >
              <span
                className="material-symbols-outlined text-lg"
                aria-hidden="true"
              >
                {showAll ? "expand_less" : "expand_more"}
              </span>
              {showAll
                ? "Show fewer reviews"
                : `Show all ${summary.reviews.length} Google reviews`}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
