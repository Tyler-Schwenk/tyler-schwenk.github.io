"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { GUEST_AREA_PATH } from "@/app/opium-den/djApi";

/**
 * the old guest dj page's address. the booth lives in the live section now
 * (/opium-den/live/guest), so this sends anyone with the old link there.
 *
 * @returns {JSX.Element} a link, for the moment before the redirect.
 */
export default function OldGuestDjPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace(GUEST_AREA_PATH);
  }, [router]);
  return (
    <p className="p-8 text-center text-sm">
      The guest DJ booth moved to <a href={GUEST_AREA_PATH} className="underline">{GUEST_AREA_PATH}</a>.
    </p>
  );
}
