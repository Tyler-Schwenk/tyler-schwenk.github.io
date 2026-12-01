import { BOOTH_PATH } from "@/app/opium-den/djApi";
import MovedPage from "@/components/opium-den/MovedPage";

/**
 * the old guest dj page's address. the booth lives in the live section now
 * (/opium-den/live/booth), so this sends anyone with the old link there.
 *
 * @returns {JSX.Element} the forward.
 */
export default function OldGuestDjPage() {
  return <MovedPage to={BOOTH_PATH} what="The DJ booth" />;
}
