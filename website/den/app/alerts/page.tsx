import { Suspense } from "react";
import AlertsLanding from "@/components/opium-den/AlertsLanding";
import { denPageMetadata } from "@/den/denMetadata";

export const metadata = denPageMetadata({
  title: "Live alerts",
  description: "Get an email when there's a live DJ set in the Opium Den",
  path: "/alerts",
});

/**
 * the live alerts page: unsubscribes from an email's link (?unsubscribe=), and is the
 * signup otherwise.
 *
 * @returns {JSX.Element} the alerts page.
 */
export default function AlertsPage() {
  // useSearchParams needs a suspense boundary in a static export
  return (
    <Suspense>
      <AlertsLanding />
    </Suspense>
  );
}
