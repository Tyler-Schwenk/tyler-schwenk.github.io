import { SET_PAGE_PATH } from "@/app/opium-den/djApi";
import MovedPage from "@/components/opium-den/MovedPage";
import { denPageMetadata } from "@/den/denMetadata";
import { DEN_SITE_URL } from "@/lib/siteMetadata";

const NEW_URL = `${DEN_SITE_URL}${SET_PAGE_PATH}`;

export const metadata = denPageMetadata({
  title: "Past set",
  description: "A recorded DJ set from the Opium Den, with its chat replaying as it plays",
  path: NEW_URL,
});

/** where set pages were first, before /opium-den/live. */
export default function OldSetPage() {
  return <MovedPage to={NEW_URL} />;
}
