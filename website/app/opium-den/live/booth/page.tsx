import { Suspense } from "react";
import { BOOTH_PATH } from "@/app/opium-den/djApi";
import GuestBooth from "@/components/opium-den/GuestBooth";
import { DEFAULT_PREVIEW_IMAGE, pageMetadata } from "@/lib/siteMetadata";

export const metadata = pageMetadata({
  title: "DJ in the den",
  description: "DJ in the Opium Den: stream live from your own decks, with your own page and sets. Ask to join or log in",
  path: BOOTH_PATH,
  image: DEFAULT_PREVIEW_IMAGE,
});

/**
 * the dj booth, the one link to send a dj: log in or ask to join (?join opens on that),
 * then their booth with their stream setup, profile and sets. tyler gets his through the
 * admin login. it reads the query
 * on the client, so it sits in Suspense. the frame comes from app/opium-den/layout.tsx,
 * the player from the root layout.
 *
 * @returns {JSX.Element} the page.
 */
export default function BoothPage() {
  return (
    <Suspense>
      <GuestBooth />
    </Suspense>
  );
}
