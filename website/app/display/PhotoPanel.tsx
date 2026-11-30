"use client";

import { useEffect, useRef } from "react";
import { fetchGalleries, fetchGalleryById, type ApiGalleryDetail } from "@/app/gallery/galleryApi";
import { API_BASE } from "@/lib/api";
import { usePoll } from "@/lib/usePoll";
import { wrapIndex } from "./kioskControl";
import { clockSlotAt, useClockSlot } from "./useClockSlot";

/**
 * Display panel: full-bleed rotation through random photos from every public
 * gallery. The photo changes on wall-clock boundaries, so when both screens
 * show photos, a `staggered` panel changes halfway between the other's changes
 * and the two screens take turns instead of flipping together. While held
 * (shortcut 1) the panel stays on the photo it was showing when the hold
 * started, stepped on by ] and [.
 */

// how long each photo stays on screen (ms)
const PHOTO_ROTATE_INTERVAL_MS = 15_000;

// a staggered panel changes this far after a normal one: halfway, so changes are evenly spaced
const PHOTO_STAGGER_OFFSET_MS = PHOTO_ROTATE_INTERVAL_MS / 2;

// how many photos ahead of the current one to keep preloaded in the browser cache
const PRELOAD_AHEAD_COUNT = 2;

// how often to re-fetch the gallery list while the panel stays up, so new photos show up (ms)
const PHOTO_LIST_REFRESH_INTERVAL_MS = 30 * 60 * 1000;

// stable empty list, so effects that depend on the photo list don't rerun every render before the first load
const NO_PHOTOS: string[] = [];

/** A photo hold: freeze on the photo showing at `frozenAtMs`, moved on `photoStep` photos. */
export interface PhotoHold {
  frozenAtMs: number;
  photoStep: number;
}

interface PhotoPanelProps {
  /** Change photos half an interval out of step with an unstaggered panel. */
  staggered?: boolean;
  /** Stop changing and stay on one photo. */
  hold?: PhotoHold | null;
}

/**
 * Fisher-Yates shuffle. Returns a new array; does not mutate the input.
 * @param items - Array to shuffle.
 * @returns A new, randomly-ordered array.
 */
function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Fetches every public gallery's photos and flattens them into one shuffled
 * list of image URLs.
 * @returns Shuffled list of full-resolution photo URLs.
 * @throws {ApiError} if the gallery list can't be fetched.
 */
async function fetchAllPhotoUrls(): Promise<string[]> {
  const galleries = await fetchGalleries();

  // a gallery that fails to load just drops out of the rotation
  const detailed = await Promise.all(galleries.map((gallery) => fetchGalleryById(gallery.id).catch(() => null)));

  const photoIds = detailed
    .filter((gallery): gallery is ApiGalleryDetail => gallery !== null)
    .flatMap((gallery) => gallery.photos.map((photo) => photo.id));

  return shuffle(photoIds.map((id) => `${API_BASE}/galleries/photos/${id}/file`));
}

export default function PhotoPanel({ staggered = false, hold = null }: PhotoPanelProps) {
  // a failed refresh keeps the last list, so the wall never goes blank over a blip
  const photoUrls = usePoll(fetchAllPhotoUrls, PHOTO_LIST_REFRESH_INTERVAL_MS).data ?? NO_PHOTOS;
  const offsetMs = staggered ? PHOTO_STAGGER_OFFSET_MS : 0;
  const liveSlot = useClockSlot(PHOTO_ROTATE_INTERVAL_MS, offsetMs);
  const slot = hold
    ? clockSlotAt(hold.frozenAtMs, PHOTO_ROTATE_INTERVAL_MS, offsetMs) + hold.photoStep
    : liveSlot;
  // each screen shuffles its own list, so the same clock still gives each screen different photos
  const photoIndex = slot !== null && photoUrls.length > 0 ? wrapIndex(slot, photoUrls.length) : null;

  // holds references to preloaded Image objects so the browser cache stays warm
  // (and the objects aren't garbage-collected) until each photo has been shown
  const preloadCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());

  useEffect(() => {
    if (photoIndex === null) return;
    for (let offset = 0; offset <= PRELOAD_AHEAD_COUNT; offset++) {
      const url = photoUrls[(photoIndex + offset) % photoUrls.length];
      if (preloadCacheRef.current.has(url)) continue;
      const image = new window.Image();
      image.src = url;
      preloadCacheRef.current.set(url, image);
    }
  }, [photoIndex, photoUrls]);

  const currentUrl = photoIndex !== null ? photoUrls[photoIndex] : undefined;

  return (
    <div className="fixed inset-0 bg-black overflow-hidden">
      {currentUrl && (
        // plain img (not next/image) so switching src reuses preloaded/cached bytes instead of remounting
        // eslint-disable-next-line @next/next/no-img-element
        <img src={currentUrl} alt="" className="w-full h-full object-contain" />
      )}
    </div>
  );
}
