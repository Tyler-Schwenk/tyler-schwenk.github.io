"use client";

import { useEffect } from "react";

/**
 * an old address that sends you on to where the page lives now, keeping whatever query
 * and hash the old link had (like ?id=3). the site's a static export, so this is the
 * redirect: it runs as soon as the page loads.
 *
 * @param {object} props
 * @param {string} props.to - where it lives now, like "https://opiumden.live/booth".
 */
export default function MovedPage({ to }: { to: string }) {
  useEffect(() => {
    // the target may already have a query (?join), so the old link's only adds to it
    const joiner = to.includes("?") ? "&" : "?";
    const query = window.location.search.slice(1);
    window.location.replace(`${to}${query ? `${joiner}${query}` : ""}${window.location.hash}`);
  }, [to]);
  return (
    <p className="p-8 text-center text-sm">
      This moved to{" "}
      <a href={to} className="underline">
        {to}
      </a>
      .
    </p>
  );
}
