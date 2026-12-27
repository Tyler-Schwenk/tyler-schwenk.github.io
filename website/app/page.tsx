"use client";

import Link from "next/link";
import { useState } from "react";
import HomeWorld from "@/components/home/HomeWorld";
import MainMenuList from "@/components/home/MainMenuList";
import { SITE_NAME, SITE_URL } from "@/lib/siteMetadata";

type HomeView = "world" | "list";

/** tells google the site's name for its results. */
const SITE_JSON_LD = { "@context": "https://schema.org", "@type": "WebSite", name: SITE_NAME, url: SITE_URL };

/**
 * the home page. defaults to the explorable pixel world, with a toggle over to
 * the classic list menu for anyone who just wants to pick from a list.
 *
 * @returns {JSX.Element} the home page layout.
 */
export default function Home() {
  const [view, setView] = useState<HomeView>("world");

  // the only text here is button labels, so data-nosnippet makes google show the meta description instead
  return (
    <div
      data-nosnippet
      className="min-h-screen bg-gradient-to-br from-gray-900 via-blue-950 to-black flex flex-col items-center justify-center pb-4 md:py-4"
    >
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(SITE_JSON_LD) }} />
      {view === "world" ? (
        <HomeWorld />
      ) : (
        <div className="w-full max-w-4xl px-4">
          <MainMenuList />
        </div>
      )}

      <div className="mt-3 flex items-center gap-6 pixel-font text-[10px] text-gray-500">
        <button
          type="button"
          onClick={() => setView(view === "world" ? "list" : "world")}
          className="hover:text-[#F8D030] transition-colors"
        >
          {view === "world" ? "LIST VIEW" : "WORLD VIEW"}
        </button>
        {/* the admin page has its own login */}
        <Link href="/admin" className="hover:text-[#F8D030] transition-colors">
          ADMIN
        </Link>
      </div>
    </div>
  );
}
