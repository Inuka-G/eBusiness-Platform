import path from "node:path";
import { config as loadEnv } from "dotenv";

// Load server/.env first, then fall back to repository root .env for missing keys
loadEnv({ path: path.resolve(process.cwd(), ".env") });
loadEnv({ path: path.resolve(process.cwd(), "../.env") });

const parsedPort = Number(process.env.PORT);

const parseCsvEnv = (value?: string): string[] =>
  (value ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 5050,
  corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:3000",
  databaseUrl: process.env.DATABASE_URL ?? "",
  directUrl: process.env.DIRECT_URL ?? "",
  supabaseUrl: process.env.SUPABASE_URL ?? "",
  supabasePublishableKey: process.env.SUPABASE_PUBLISHABLE_KEY ?? "",
  supabaseSecretKey: process.env.SUPABASE_SECRET_KEY ?? "",
  supabaseProductImageBucket: process.env.SUPABASE_PRODUCT_IMAGE_BUCKET?.trim() || "product-images",
  supabaseJwksUrl: process.env.SUPABASE_JWKS_URL ?? "",
  firebaseProjectId:
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ||
    "ebusiness-platform",
  firebaseClientEmail: process.env.FIREBASE_CLIENT_EMAIL?.trim() ?? "",
  firebasePrivateKey: (process.env.FIREBASE_PRIVATE_KEY ?? "").replace(
    /\\n/g,
    "\n",
  ),
  ownerEmails: parseCsvEnv(process.env.OWNER_EMAILS),
  adminInviteCode: process.env.ADMIN_INVITE_CODE ?? "",
  payhereMerchantId: process.env.PAYHERE_MERCHANT_ID?.trim() ?? "",
  payhereMerchantSecret: process.env.PAYHERE_MERCHANT_SECRET?.trim() ?? "",
  payhereSandbox:
    (process.env.PAYHERE_SANDBOX ?? "true").trim().toLowerCase() !== "false",
  frontendUrl: (
    process.env.FRONTEND_URL?.trim() || "http://localhost:3000"
  ).replace(/\/+$/, ""),
  backendPublicUrl: (process.env.BACKEND_PUBLIC_URL?.trim() || "").replace(
    /\/+$/,
    "",
  ),
  googlePlacesApiKey: process.env.GOOGLE_PLACES_API_KEY?.trim() ?? "",
  googlePlaceId: process.env.GOOGLE_PLACE_ID?.trim() ?? "",
  googleReviewsUrl: process.env.GOOGLE_REVIEWS_URL?.trim() ?? "",
} as const;

export default env;
