import { router, type Href } from "expo-router";

/**
 * opens a page by its path. the app's paths are the site's, so its path builders
 * (djSetPagePath and so on) work here too. one in another tab opens over that tab's own
 * first page, so there's a way back.
 */
export function go(path: string): void {
  router.push(path as Href, { withAnchor: true });
}
