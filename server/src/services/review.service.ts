import env from "../config/env.js";

export interface GoogleReviewItem {
  id: string;
  authorName: string;
  authorLocation?: string;
  authorPhotoUrl?: string | null;
  rating: number;
  relativeTimeDescription: string;
  text: string;
  orderHighlight?: string;
  isLocalGuide?: boolean;
  authorUrl?: string | null;
}

export interface GoogleReviewsSummary {
  businessName: string;
  locationLabel: string;
  rating: number;
  totalReviews: number;
  googleMapsUrl: string;
  writeReviewUrl: string;
  source: "google_places" | "curated";
  reviews: GoogleReviewItem[];
}

interface PlacesV1Review {
  name?: string;
  rating?: number;
  relativePublishTimeDescription?: string;
  text?: { text?: string };
  originalText?: { text?: string };
  authorAttribution?: {
    displayName?: string;
    uri?: string;
    photoUri?: string;
  };
}

interface PlacesV1Response {
  displayName?: { text?: string };
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  reviews?: PlacesV1Review[];
}

export interface ReviewServiceConfig {
  apiKey?: string;
  placeId?: string;
  reviewsUrl?: string;
  cacheTtlMs?: number;
  fetchFn?: typeof fetch;
  now?: () => number;
}

const DEFAULT_GOOGLE_MAPS_URL =
  "https://www.google.com/maps/search/?api=1&query=Hasi%27s+Home+Made+Kelaniya";

const CACHE_TTL_MS = 60 * 60 * 1000;

export const CURATED_GOOGLE_REVIEWS: GoogleReviewItem[] = [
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
];

function buildFallbackSummary(
  placeId: string,
  reviewsUrl: string,
): GoogleReviewsSummary {
  const googleMapsUrl = reviewsUrl || DEFAULT_GOOGLE_MAPS_URL;
  const writeReviewUrl = placeId
    ? `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}`
    : googleMapsUrl;

  return {
    businessName: "Hasi's Home Made",
    locationLabel: "Dalugama, Kelaniya",
    rating: 5.0,
    totalReviews: 24,
    googleMapsUrl,
    writeReviewUrl,
    source: "curated",
    reviews: CURATED_GOOGLE_REVIEWS,
  };
}

function mapPlacesReview(
  review: PlacesV1Review,
  index: number,
): GoogleReviewItem | null {
  const text = (review.text?.text ?? review.originalText?.text ?? "").trim();
  const authorName = (review.authorAttribution?.displayName ?? "").trim();
  if (!text || !authorName) return null;

  const rawRating = Number(review.rating ?? 5);
  const rating = Number.isFinite(rawRating)
    ? Math.min(5, Math.max(1, Math.round(rawRating)))
    : 5;

  return {
    id: review.name || `google-review-${index + 1}`,
    authorName,
    authorPhotoUrl: review.authorAttribution?.photoUri ?? null,
    authorUrl: review.authorAttribution?.uri ?? null,
    rating,
    relativeTimeDescription:
      review.relativePublishTimeDescription?.trim() || "Recently on Google",
    text,
  };
}

export function createReviewService(config: ReviewServiceConfig = {}) {
  const apiKey = config.apiKey ?? env.googlePlacesApiKey;
  const placeId = config.placeId ?? env.googlePlaceId;
  const reviewsUrl = config.reviewsUrl ?? env.googleReviewsUrl;
  const cacheTtlMs = config.cacheTtlMs ?? CACHE_TTL_MS;
  const fetchFn = config.fetchFn ?? fetch;
  const now = config.now ?? (() => Date.now());

  let cached: { data: GoogleReviewsSummary; expiresAt: number } | null = null;

  const getGoogleReviews = async (): Promise<GoogleReviewsSummary> => {
    const fallback = buildFallbackSummary(placeId, reviewsUrl);

    if (!apiKey || !placeId) {
      return fallback;
    }

    if (cached && now() < cached.expiresAt) {
      return cached.data;
    }

    try {
      const endpoint = `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`;
      const response = await fetchFn(endpoint, {
        method: "GET",
        headers: {
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask":
            "displayName,rating,userRatingCount,googleMapsUri,reviews",
        },
      });

      if (!response.ok) {
        return cached?.data ?? fallback;
      }

      const payload = (await response.json()) as PlacesV1Response;
      const mappedReviews = (payload.reviews ?? [])
        .map(mapPlacesReview)
        .filter((item): item is GoogleReviewItem => item !== null);

      if (mappedReviews.length === 0) {
        return cached?.data ?? fallback;
      }

      const googleMapsUrl =
        reviewsUrl || payload.googleMapsUri || fallback.googleMapsUrl;

      const liveSummary: GoogleReviewsSummary = {
        businessName: payload.displayName?.text?.trim() || "Hasi's Home Made",
        locationLabel: "Dalugama, Kelaniya",
        rating:
          typeof payload.rating === "number" && Number.isFinite(payload.rating)
            ? Number(payload.rating.toFixed(1))
            : fallback.rating,
        totalReviews:
          typeof payload.userRatingCount === "number" &&
          Number.isFinite(payload.userRatingCount)
            ? payload.userRatingCount
            : mappedReviews.length,
        googleMapsUrl,
        writeReviewUrl: fallback.writeReviewUrl,
        source: "google_places",
        reviews: mappedReviews,
      };

      cached = {
        data: liveSummary,
        expiresAt: now() + cacheTtlMs,
      };

      return liveSummary;
    } catch {
      return cached?.data ?? fallback;
    }
  };

  return { getGoogleReviews };
}

const defaultReviewService = createReviewService();

export const getGoogleReviews = () => defaultReviewService.getGoogleReviews();
