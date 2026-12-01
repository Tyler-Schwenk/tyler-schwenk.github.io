"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * an old address that sends you on to where the page lives now, keeping whatever query
 * and hash the old link had (like ?join). the site's a static export, so this is the
 * redirect: it runs as soon as the page loads.
 *
 * @param {object} props
 * @param {string} props.to - where it lives now, like "/opium-den/live/booth".
 * @param {string} props.what - what moved, for the line shown before the redirect.
 * @returns {JSX.Element} a link, for the moment before the redirect.
 */
export default function MovedPage({ to, what }: { to: string; what: string }) {
  const router = useRouter();
  useEffect(() => {
    // the target may already have a query (?join), so the old link's only adds to it
    const joiner = to.includes("?") ? "&" : "?";
    const query = window.location.search.slice(1);
    router.replace(`${to}${query ? `${joiner}${query}` : ""}${window.location.hash}`);
  }, [router, to]);
  return (
    <p className="p-8 text-center text-sm">
      {what} moved to{" "}
      <a href={to} className="underline">
        {to}
      </a>
      .
    </p>
  );
}
