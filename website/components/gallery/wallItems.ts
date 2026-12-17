import type { ApiPhoto, ApiVideo } from "@/app/gallery/galleryApi";

export interface Album {
  slug: string;
  title: string;
  description: string;
  createdAt: string;
  /** never empty */
  photos: ApiPhoto[];
  externalLink?: { url: string; text: string };
}

/** one tile on the wall. */
export type WallItem = { kind: "album"; album: Album } | { kind: "video"; video: ApiVideo };

/**
 * slots videos in among the trips. trips keep their order; a video goes right before its trip
 * in tripForVideo, else before the first trip uploaded earlier than it.
 *
 * @param tripForVideo - video slug to trip slug, for videos whose upload date puts them in the wrong spot.
 */
export function mergeVideos(trips: Album[], videos: ApiVideo[], tripForVideo: Record<string, string>): WallItem[] {
  const newestFirst = [...videos].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const videosBefore = trips.map((): ApiVideo[] => []);
  const oldest: ApiVideo[] = [];
  for (const video of newestFirst) {
    const pinned = trips.findIndex((trip) => trip.slug === tripForVideo[video.slug]);
    const index =
      pinned >= 0 ? pinned : trips.findIndex((trip) => Date.parse(trip.createdAt) < Date.parse(video.created_at));
    (videosBefore[index] ?? oldest).push(video);
  }
  const toItem = (video: ApiVideo): WallItem => ({ kind: "video", video });
  return [
    ...trips.flatMap((album, i): WallItem[] => [...videosBefore[i].map(toItem), { kind: "album", album }]),
    ...oldest.map(toItem),
  ];
}
