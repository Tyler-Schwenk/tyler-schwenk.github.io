import { Suspense } from "react";
import LiveRoom from "@/components/opium-den/LiveRoom";
import { denPageMetadata } from "@/den/denMetadata";

export const metadata = denPageMetadata({
  title: "Live room",
  description: "Live DJ sets from the Opium Den, with a chat to hang out in while they play",
  path: "/room",
});

/**
 * the opium den's live rooms: a stream and its chat, the live stream's full view, picked
 * by ?room= (a static page that reads the query on the client).
 *
 * @returns {JSX.Element} the live room page.
 */
export default function LiveRoomPage() {
  // useSearchParams needs a suspense boundary in a static export
  return (
    <Suspense>
      <LiveRoom />
    </Suspense>
  );
}
