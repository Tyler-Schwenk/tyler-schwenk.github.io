"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { GUEST_JOIN_PATH } from "@/app/opium-den/djApi";

/**
 * where asking to join used to be. it's part of the guest dj page now, opened on asking
 * with ?join, so this sends anyone with the old link there.
 *
 * @returns {JSX.Element} a link, for the moment before the redirect.
 */
export default function OldGuestJoinPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace(GUEST_JOIN_PATH);
  }, [router]);
  return (
    <p className="p-8 text-center text-sm">
      Asking to join moved to{" "}
      <a href={GUEST_JOIN_PATH} className="underline">
        {GUEST_JOIN_PATH}
      </a>
      .
    </p>
  );
}
