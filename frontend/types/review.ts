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
