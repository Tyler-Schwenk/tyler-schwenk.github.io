import { BOOTH_PATH } from "@/app/opium-den/djApi";
import MovedPage from "@/components/opium-den/MovedPage";
import { denPageMetadata } from "@/den/denMetadata";
import { DEN_SITE_URL } from "@/lib/siteMetadata";

const NEW_URL = `${DEN_SITE_URL}${BOOTH_PATH}`;

export const metadata = denPageMetadata({
  title: "DJ booth",
  description: "DJ in the Opium Den: stream live from your own decks, with your own page and sets",
  path: NEW_URL,
});

/** where the dj booth was first. */
export default function OldGuestDjPage() {
  return <MovedPage to={NEW_URL} />;
}
