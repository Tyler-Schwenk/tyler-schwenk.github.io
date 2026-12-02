import { BOOTH_JOIN_PATH } from "@/app/opium-den/djApi";
import MovedPage from "@/components/opium-den/MovedPage";

/**
 * where signing up used to be. it's part of the dj booth now, opened on making an account with
 * ?join, so this sends anyone with the old link there.
 *
 * @returns {JSX.Element} the forward.
 */
export default function OldJoinPage() {
  return <MovedPage to={BOOTH_JOIN_PATH} what="Making a DJ account" />;
}
