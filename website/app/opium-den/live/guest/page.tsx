import { Suspense } from "react";
import { GUEST_AREA_PATH } from "@/app/opium-den/djApi";
import GuestBooth from "@/components/opium-den/GuestBooth";
import { DEFAULT_PREVIEW_IMAGE, pageMetadata } from "@/lib/siteMetadata";

export const metadata = pageMetadata({
  title: "DJ in the den",
  description: "Guest DJs in the Opium Den: stream live from your own decks, with your own page and sets. Ask to join or log in",
  path: GUEST_AREA_PATH,
  image: DEFAULT_PREVIEW_IMAGE,
});

/**
 * the guest dj page, the one link to send a dj: log in or ask to join (?join opens on
 * that), then their booth with their stream setup, profile and sets. it reads the query
 * on the client, so it sits in Suspense. the frame comes from app/opium-den/layout.tsx,
 * the player from the root layout.
 *
 * @returns {JSX.Element} the page.
 */
export default function GuestBoothPage() {
  return (
    <Suspense>
      <GuestBooth />
    </Suspense>
  );
}
