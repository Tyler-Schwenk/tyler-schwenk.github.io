import { Suspense } from "react";
import SetReplay from "@/components/opium-den/SetReplay";
import { denPageMetadata } from "@/den/denMetadata";

export const metadata = denPageMetadata({
  title: "Past set",
  description: "A recorded DJ set from the Opium Den, with its chat replaying as it plays",
  path: "/set",
});

/**
 * one recorded set replayed with its chat, picked by ?id=: the set's full view. a static
 * page that reads the query on the client, so new sets need no rebuild.
 *
 * @returns {JSX.Element} the set page.
 */
export default function SetPage() {
  // useSearchParams needs a suspense boundary in a static export
  return (
    <Suspense>
      <SetReplay />
    </Suspense>
  );
}
