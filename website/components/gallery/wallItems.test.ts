import { describe, expect, it } from "vitest";
import type { ApiVideo } from "@/app/gallery/galleryApi";
import { mergeVideos, type Album } from "./wallItems";

const trip = (slug: string, createdAt: string): Album => ({ slug, createdAt, title: slug, description: "", photos: [] });
const video = (slug: string, created_at: string): ApiVideo => ({
  id: 1, slug, created_at, title: slug, description: null, has_public_cut: false, width: null, height: null, duration: null,
});

const trips = [trip("fall", "2026-10-01"), trip("summer", "2026-07-01"), trip("spring", "2026-04-01")];
const order = (videos: ApiVideo[], pins = {}) =>
  mergeVideos(trips, videos, pins).map((item) => (item.kind === "album" ? item.album.slug : `v:${item.video.slug}`));

describe("mergeVideos", () => {
  it("slots videos between trips by date, newest first", () => {
    expect(order([video("may", "2026-05-01"), video("june", "2026-06-01"), video("dec", "2026-12-01")])).toEqual([
      "v:dec", "fall", "summer", "v:june", "v:may", "spring",
    ]);
  });

  it("puts videos older than every trip last", () => {
    expect(order([video("old", "2020-01-01")])).toEqual(["fall", "summer", "spring", "v:old"]);
  });

  it("keeps a pinned video with its trip whatever its date", () => {
    expect(order([video("clip", "2026-12-01")], { clip: "spring" })).toEqual(["fall", "summer", "v:clip", "spring"]);
  });

  it("falls back to the date when the pinned trip is gone", () => {
    expect(order([video("clip", "2026-12-01")], { clip: "deleted" })[0]).toBe("v:clip");
  });
});
