"use client";

import Link from "next/link";
import type { MouseEvent } from "react";
import { ABOUT_PATH, ARCHIVE_PATH, ARTISTS_PATH, LIVE_ROOM_PATH, LIVE_SECTION_PATH } from "@/app/opium-den/djApi";
import styles from "./hifi.module.css";

const MENU_ID = "den-menu";
const MENU_LINKS = [
  { label: "Home", href: LIVE_SECTION_PATH },
  { label: "Live", href: LIVE_ROOM_PATH },
  { label: "Artists", href: ARTISTS_PATH },
  { label: "Archive", href: ARCHIVE_PATH },
  { label: "About", href: ABOUT_PATH },
];

// the layout outlives the page change, so the menu has to be shut by hand
function closeMenu(event: MouseEvent<HTMLElement>) {
  event.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover();
}

/** opiumden.live's hamburger menu, floating top right on every page. a native popover, so esc or a tap outside shuts it. */
export default function DenMenu() {
  return (
    <div className="fixed right-4 top-4 z-50 sm:right-8">
      <button
        type="button"
        popoverTarget={MENU_ID}
        aria-label="Menu"
        className="flex h-12 w-12 flex-col items-center justify-center gap-1.5 bg-den-bg text-den-ink transition-colors hover:text-den-accent-soft"
      >
        {[0, 1, 2].map((bar) => (
          <span key={bar} className="h-0.5 w-7 bg-current shadow-[0_0_8px_currentColor]" />
        ))}
      </button>
      <nav
        id={MENU_ID}
        popover="auto"
        aria-label="Main"
        className="fixed inset-auto right-4 top-[4.5rem] m-0 min-w-52 border-2 border-den-ink bg-den-bg p-2 text-den-ink sm:right-8"
      >
        {MENU_LINKS.map(({ label, href }) => (
          <Link key={label} href={href} onClick={closeMenu} className={`${styles.label} ${styles.link} block px-4 py-3.5`}>
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
