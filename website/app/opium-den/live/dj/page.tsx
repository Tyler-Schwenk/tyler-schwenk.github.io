import { Suspense } from "react";
import DjProfile from "@/components/opium-den/DjProfile";
import { DEFAULT_PREVIEW_IMAGE, pageMetadata } from "@/lib/siteMetadata";

export const metadata = pageMetadata({
  title: "Guest DJ",
  description: "A guest DJ in the Opium Den: who they are, where to find them, and every set they've played here",
  path: "/opium-den/live/dj",
  image: DEFAULT_PREVIEW_IMAGE,
});

/**
 * a guest dj's public page, picked by ?name=<handle>. a static page that reads the query
 * on the client, so new djs need no rebuild. the frame comes from
 * app/opium-den/layout.tsx, the player from the root layout.
 *
 * @returns {JSX.Element} the dj's page.
 */
export default function DjProfilePage() {
  // useSearchParams needs a suspense boundary in a static export
  return (
    <Suspense>
      <DjProfile />
    </Suspense>
  );
}
