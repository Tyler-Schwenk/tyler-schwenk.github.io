import { Suspense } from "react";
import DjProfile from "@/components/opium-den/DjProfile";
import { denPageMetadata } from "@/den/denMetadata";

export const metadata = denPageMetadata({
  title: "Artist",
  description: "An artist in the Opium Den: who they are, where to find them, and every set they've played here",
  path: "/dj",
});

/**
 * a guest dj's public page, picked by ?name=<handle>. a static page that reads the query
 * on the client, so new djs need no rebuild.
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
