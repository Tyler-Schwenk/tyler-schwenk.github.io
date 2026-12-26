import { Suspense } from "react";
import { BOOTH_PATH } from "@/app/opium-den/djApi";
import GuestBooth from "@/components/opium-den/GuestBooth";
import { denPageMetadata } from "@/den/denMetadata";

export const metadata = denPageMetadata({
  title: "DJ in the den",
  description: "DJ in the Opium Den: stream live from your own decks, with your own page and sets. Make an account or log in",
  path: BOOTH_PATH,
});

/**
 * the dj booth, the one link to send a dj: log in or make an account (?join opens on that),
 * then their booth with their setup checklist, profile and sets. tyler gets his through the
 * admin login. it reads the query
 * on the client, so it sits in Suspense.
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
