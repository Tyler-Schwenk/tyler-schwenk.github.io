import type { Metadata } from "next";
import { BOOTH_PATH } from "@/app/opium-den/djApi";
import MovedPage from "@/components/opium-den/MovedPage";

export const metadata: Metadata = {
  title: "DJ booth",
  robots: { index: false, follow: false },
};

/**
 * where the dj booth used to be (/opium-den/live/guest). it's /opium-den/live/booth now;
 * this forwards links already sent out, ?join and all.
 *
 * @returns {JSX.Element} the forward.
 */
export default function OldBoothPage() {
  return <MovedPage to={BOOTH_PATH} what="The DJ booth" />;
}
