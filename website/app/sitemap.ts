import type { MetadataRoute } from "next";
import { EVENTS } from "@/app/events/data";
import { SITE_URL } from "@/lib/siteMetadata";

export const dynamic = "force-static";


const STATIC_ROUTES = [
  "/",
  "/events",
  ...EVENTS.map((event) => `/events/${event.slug}`),
  "/biking",
  "/pac-tyler",
  "/gallery",
  "/kitchen",
  "/garden",
  "/solar",
  "/kiln",
  "/console",
  "/community-board",
  "/library",
  "/flies",
  "/monitor",
  "/opium-den",
  "/public-square",
  "/mallard",
  "/projects/ribbit-radar",
  "/projects/trade-routes",
  "/projects/others",
  "/sd-workspaces",
  "/everything",
];

const PRIORITY_HIGHEST = 1.0;
const PRIORITY_HIGH = 0.8;
const CHANGE_FREQUENCY_MONTHLY: MetadataRoute.Sitemap[number]["changeFrequency"] = "monthly";

/**
 * Builds a fully-qualified URL for a route path.
 *
 * @param {string} path - Route path beginning with a slash.
 * @returns {string} Absolute URL for the route.
 */
function buildUrl(path: string): string {
  return `${SITE_URL}${path}`;
}

/**
 * Generates the sitemap entries for the site.
 *
 * @returns {MetadataRoute.Sitemap} Sitemap definition for static routes.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();

  return STATIC_ROUTES.map((route, index) => ({
    url: buildUrl(route),
    lastModified,
    changeFrequency: CHANGE_FREQUENCY_MONTHLY,
    priority: index === 0 ? PRIORITY_HIGHEST : PRIORITY_HIGH,
  }));
}
