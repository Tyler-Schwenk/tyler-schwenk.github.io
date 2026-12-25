import { Fragment } from "react";
import { FeatureTitle } from "@/components/gallery/GalleryTitles";
import GalleryWall from "@/components/gallery/GalleryWall";
import LaserBackdrop from "@/components/gallery/LaserBackdrop";
import styles from "@/components/gallery/gallery.module.css";
import { mergeVideos, type Album } from "@/components/gallery/wallItems";
import PageWrapper from "@/components/PageWrapper";
import { fetchGalleries, fetchGalleryBySlug, fetchVideos, type ApiGallery, type ApiGalleryDetail, type ApiVideo } from "./galleryApi";
import { ogCard, pageMetadata } from "@/lib/siteMetadata";

export const metadata = pageMetadata({
  title: "Gallery",
  description: "Photos from trips and of the people I love",
  path: "/gallery",
  image: ogCard("gallery", "pixel art camera"),
});

// slugs that belong under the People section; everything else is Trips
const PEOPLE_SLUGS = new Set(["friends", "college", "palestinepals", "family", "bikenite"]);

// videos with their own dedicated page — excluded here so they don't also get a gallery card
const EXCLUDED_VIDEO_SLUGS = new Set(["garden-timelapse"]);

// photo galleries with their own dedicated page — excluded here for the same reason
const EXCLUDED_GALLERY_SLUGS = new Set(["garden-photos"]);

// videos sit among the trips by upload date. these were uploaded long after their trip
// (or the trip's photos were), so they're placed next to it instead
const TRIP_FOR_VIDEO: Record<string, string> = {
  "jordan": "jordan",
  "el-cap-video": "elcap",
};

// Pi-hosted galleries that also have an external link for more photos.
// the link shows under the album's description.
const GALLERY_EXTRA_LINKS: Record<string, Album["externalLink"]> = {
  "elcap": { url: "https://vish.ventures/triple-direct", text: "See Vishal's El Cap photos" },
  "halfdome": { url: "https://vish.ventures/yosemite-05-24/rnwf", text: "See Vishal's Half Dome photos" },
  "bikenite": { url: "https://www.instagram.com/bikenitesd/", text: "Bike Nite SD on Instagram" },
};

// --- API helpers ---

/**
 * Fetches metadata for all public galleries from the Pi API.
 * Returns empty array if the API is unreachable.
 */
async function fetchAllGalleries(): Promise<ApiGallery[]> {
  try {
    return await fetchGalleries();
  } catch {
    console.warn("could not fetch galleries from API");
    return [];
  }
}

/**
 * Fetches a gallery and its photos by slug from the Pi API.
 * Returns null if the gallery doesn't exist or the API is unreachable.
 */
async function loadGalleryBySlug(slug: string): Promise<ApiGalleryDetail | null> {
  try {
    return await fetchGalleryBySlug(slug);
  } catch {
    console.warn(`could not fetch gallery "${slug}" from API — leaving it empty`);
    return null;
  }
}

/**
 * Fetches all public videos from the Pi API.
 * Returns empty array if the API is unreachable.
 */
async function fetchAllVideos(): Promise<ApiVideo[]> {
  try {
    return await fetchVideos();
  } catch {
    console.warn("could not fetch videos from API — leaving them out");
    return [];
  }
}

/** loads each gallery's photos, dropping galleries that have none to show. */
async function loadAlbums(galleries: ApiGallery[]): Promise<Album[]> {
  const albums = await Promise.all(
    galleries.map(async (gallery) => ({
      slug: gallery.slug,
      title: gallery.name,
      description: gallery.description ?? "",
      createdAt: gallery.created_at,
      photos: (await loadGalleryBySlug(gallery.slug))?.photos ?? [],
      externalLink: GALLERY_EXTRA_LINKS[gallery.slug],
    }))
  );
  return albums.filter((album) => album.photos.length > 0);
}

const FRIENDS = [
  { name: "Franky", url: "https://frankyhanen.com/" },
  { name: "Tava", url: "https://tavakessler.com/" },
  { name: "Vishal", url: "https://vish.ventures/" },
  { name: "Sam", url: "https://www.samuelsfilm.com/" },
];

export default async function GalleryPage() {
  const [fetchedGalleries, fetchedVideos] = await Promise.all([fetchAllGalleries(), fetchAllVideos()]);
  const galleries = fetchedGalleries.filter((g) => !EXCLUDED_GALLERY_SLUGS.has(g.slug));
  const videos = fetchedVideos.filter((v) => !EXCLUDED_VIDEO_SLUGS.has(v.slug));

  const [trips, people] = await Promise.all([
    loadAlbums(galleries.filter((g) => !PEOPLE_SLUGS.has(g.slug))),
    loadAlbums(galleries.filter((g) => PEOPLE_SLUGS.has(g.slug))),
  ]);

  return (
    <div className={styles.page}>
      <LaserBackdrop />
      <PageWrapper>
        <div className="pb-20 sm:px-6">
          <GalleryWall
            trips={mergeVideos(trips, videos, TRIP_FOR_VIDEO)}
            people={people.map((album) => ({ kind: "album", album }))}
          >
            {/* side padding clears the fixed nav button */}
            <div className="px-20 pt-6">
              <FeatureTitle text="Gallery" />
            </div>
            <p className="mx-auto mb-5 mt-3 max-w-3xl px-4 text-center text-sm [text-shadow:0_0_6px_#000,0_0_3px_#000] sm:text-base">
              Lots of these photos were taken by my more talented friends:{" "}
              {FRIENDS.map((friend, i) => (
                <Fragment key={friend.name}>
                  {i > 0 && ", "}
                  <a
                    href={friend.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-1 font-semibold text-white underline decoration-cyan-400 underline-offset-4 hover:text-cyan-300"
                  >
                    {friend.name}
                  </a>
                </Fragment>
              ))}
            </p>
          </GalleryWall>
        </div>
      </PageWrapper>
    </div>
  );
}
