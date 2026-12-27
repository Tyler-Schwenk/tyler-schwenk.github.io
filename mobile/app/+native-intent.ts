import { ARCHIVE_PATH } from "@/app/opium-den/djApi";
import { DEN_SITE_URL } from "@/lib/siteMetadata";
import { go } from "~/lib/go";

/** where a link to the site goes in the app. its archive's part of its front page, and a tab here. */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  if (!path.startsWith(DEN_SITE_URL)) return path;
  const page = path.slice(DEN_SITE_URL.length) || "/";
  const appPage = page === ARCHIVE_PATH ? "/archive" : page;
  if (initial) return appPage;
  // opened by go(), a page comes with its tab's first page behind it, which the router's own way doesn't do
  go(appPage);
  return null;
}
