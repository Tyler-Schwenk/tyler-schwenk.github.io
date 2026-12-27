import type { MetadataRoute } from "next";
import { ABOUT_PATH, ALERTS_PAGE_PATH, ARTISTS_PATH, BOOTH_GUIDE_PATH, BOOTH_PATH, LIVE_ROOM_PATH } from "@/app/opium-den/djApi";
import { DELETE_ACCOUNT_PATH, PRIVACY_PATH, RULES_PATH } from "@/components/opium-den/denPolicies";
import { DEN_SITE_URL } from "@/lib/siteMetadata";

export const dynamic = "force-static";

// a set's and a dj's page need a query to show anything, so they're left out
const PATHS = ["/", ABOUT_PATH, ARTISTS_PATH, LIVE_ROOM_PATH, ALERTS_PAGE_PATH, BOOTH_PATH, BOOTH_GUIDE_PATH, RULES_PATH, PRIVACY_PATH, DELETE_ACCOUNT_PATH];

export default function sitemap(): MetadataRoute.Sitemap {
  return PATHS.map((path) => ({ url: `${DEN_SITE_URL}${path}` }));
}
