import assert from "node:assert/strict";
import test from "node:test";
import type { Request, Response } from "express";
import { createReviewController } from "../src/controllers/review.controller.js";
import { createReviewService } from "../src/services/review.service.js";

const makeMockRes = () => {
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return res as unknown as Response & { statusCode: number; body: unknown };
};

test("returns curated Google reviews fallback when API credentials are missing", async () => {
  const service = createReviewService({
    apiKey: "",
    placeId: "",
    reviewsUrl: "",
  });

  const summary = await service.getGoogleReviews();

  assert.equal(summary.source, "curated");
  assert.equal(summary.businessName, "Hasi's Home Made");
  assert.equal(summary.rating, 5);
  assert.ok(summary.reviews.length >= 3);
  assert.ok(summary.googleMapsUrl.includes("google.com/maps"));
});

test("fetches and caches live Google Places reviews when configured", async () => {
  let fetchCalls = 0;
  let currentTime = 1_000_000;

  const mockFetch = (async () => {
    fetchCalls += 1;
    return new Response(
      JSON.stringify({
        displayName: { text: "Hasi's Home Made" },
        rating: 4.9,
        userRatingCount: 42,
        googleMapsUri: "https://maps.google.com/?cid=12345",
        reviews: [
          {
            name: "places/abc/reviews/1",
            rating: 5,
            relativePublishTimeDescription: "3 days ago",
            text: { text: "Fresh homemade short eats and warm service!" },
            authorAttribution: {
              displayName: "Amaya Silva",
              uri: "https://www.google.com/maps/contrib/1",
              photoUri: "https://lh3.googleusercontent.com/avatar.png",
            },
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }) as typeof fetch;

  const service = createReviewService({
    apiKey: "test-api-key",
    placeId: "place-123",
    cacheTtlMs: 60_000,
    fetchFn: mockFetch,
    now: () => currentTime,
  });

  const first = await service.getGoogleReviews();
  assert.equal(first.source, "google_places");
  assert.equal(first.rating, 4.9);
  assert.equal(first.totalReviews, 42);
  assert.equal(first.googleMapsUrl, "https://maps.google.com/?cid=12345");
  assert.equal(first.writeReviewUrl, "https://search.google.com/local/writereview?placeid=place-123");
  assert.equal(first.reviews.length, 1);
  assert.equal(first.reviews[0]?.authorName, "Amaya Silva");
  assert.equal(fetchCalls, 1);

  currentTime += 10_000;
  const second = await service.getGoogleReviews();
  assert.equal(second.reviews[0]?.authorName, "Amaya Silva");
  assert.equal(fetchCalls, 1);
});

test("falls back to curated reviews when Google Places API fails", async () => {
  const failingFetch = (async () =>
    new Response("Upstream error", { status: 502 })) as typeof fetch;

  const service = createReviewService({
    apiKey: "test-api-key",
    placeId: "place-123",
    fetchFn: failingFetch,
  });

  const summary = await service.getGoogleReviews();
  assert.equal(summary.source, "curated");
  assert.ok(summary.reviews.length >= 3);
});

test("review controller responds with HTTP 200 and standard success envelope", async () => {
  const service = createReviewService({ apiKey: "", placeId: "" });
  const controller = createReviewController(service.getGoogleReviews);
  const res = makeMockRes();

  await controller.getGoogleReviewsHandler({} as Request, res);

  assert.equal(res.statusCode, 200);
  const body = res.body as { success: boolean; data: { businessName: string } };
  assert.equal(body.success, true);
  assert.equal(body.data.businessName, "Hasi's Home Made");
});
