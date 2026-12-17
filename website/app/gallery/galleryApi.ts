import { API_BASE } from "@/lib/api";
import { fetchJson } from "@/lib/http";

/**
 * types and fetchers for the backend's public gallery and video endpoints
 * (see pi/docs/api.md). every fetcher throws an ApiError when the backend can't
 * be reached or answers with an error, so each page picks its own fallback.
 */

/** a photo's id, where it sits in its gallery, and its size in pixels (null for older uploads). */
export interface ApiPhoto {
  id: number;
  display_order: number;
  width: number | null;
  height: number | null;
}

/** a gallery as GET /galleries lists it. */
export interface ApiGallery {
  id: number;
  name: string;
  description: string | null;
  slug: string;
  photo_count: number | null;
  created_at: string;
}

/** a gallery with its photos, as GET /galleries/{id} and /galleries/slug/{slug} return it. */
export interface ApiGalleryDetail {
  name: string;
  description: string | null;
  photos: ApiPhoto[];
}

/** a video's metadata. the file itself is at videoStreamUrl(id). */
export interface ApiVideo {
  id: number;
  title: string;
  description: string | null;
  slug: string;
  /** logged-out viewers get an edited cut; logins get the full video by sending their token */
  has_public_cut: boolean;
  width: number | null;
  height: number | null;
  /** seconds */
  duration: number | null;
  created_at: string;
}

/**
 * lists the public galleries.
 *
 * @returns {Promise<ApiGallery[]>} the galleries.
 */
export const fetchGalleries = (): Promise<ApiGallery[]> =>
  fetchJson(`${API_BASE}/galleries`, {}, "couldn't load the galleries");

/**
 * gets a gallery and its photos by id.
 *
 * @param {number} id - the gallery's id.
 * @returns {Promise<ApiGalleryDetail>} the gallery.
 */
export const fetchGalleryById = (id: number): Promise<ApiGalleryDetail> =>
  fetchJson(`${API_BASE}/galleries/${id}`, {}, `couldn't load gallery ${id}`);

/**
 * gets a gallery and its photos by its stable slug.
 *
 * @param {string} slug - the gallery's slug.
 * @returns {Promise<ApiGalleryDetail>} the gallery.
 */
export const fetchGalleryBySlug = (slug: string): Promise<ApiGalleryDetail> =>
  fetchJson(`${API_BASE}/galleries/slug/${slug}`, {}, `couldn't load gallery "${slug}"`);

/**
 * lists the public videos.
 *
 * @returns {Promise<ApiVideo[]>} the videos, in the backend's order.
 */
export const fetchVideos = (): Promise<ApiVideo[]> =>
  fetchJson(`${API_BASE}/videos`, {}, "couldn't load the videos");

/**
 * gets a video's metadata by its stable slug.
 *
 * @param {string} slug - the video's slug.
 * @returns {Promise<ApiVideo>} the video.
 */
export const fetchVideoBySlug = (slug: string): Promise<ApiVideo> =>
  fetchJson(`${API_BASE}/videos/slug/${slug}`, {}, `couldn't load video "${slug}"`);
