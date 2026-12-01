import type { Metadata } from "next";
import { BOOTH_GUIDE_PATH } from "@/app/opium-den/djApi";
import MovedPage from "@/components/opium-den/MovedPage";

export const metadata: Metadata = {
  title: "DJ setup guide",
  robots: { index: false, follow: false },
};

/**
 * where the setup guide used to be (/opium-den/live/guest/guide). it's under the booth
 * now; this forwards links already sent out, #step-n and all.
 *
 * @returns {JSX.Element} the forward.
 */
export default function OldGuidePage() {
  return <MovedPage to={BOOTH_GUIDE_PATH} what="The DJ setup guide" />;
}
