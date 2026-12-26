"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { ADMIN_TOKEN_STORAGE_KEY } from "@/app/admin/adminApi";
import { sendPageView } from "@/app/analytics/analyticsApi";
import { KILN_TOKEN_KEY } from "@/app/kiln/kilnJournalApi";
import { ADMIN_TOKEN_STORAGE_KEY as KITCHEN_TOKEN_STORAGE_KEY } from "@/components/kitchen/types";
import { GUEST_TOKEN_STORAGE_KEY } from "@/components/opium-den/GuestBooth";
import { readChatNickname } from "@/components/opium-den/useDjChat";
import { isTokenExpired } from "@/lib/useAdminAuth";

// admin first, so a browser holding several logins is labeled as tyler
const LOGIN_TOKEN_KEYS = [ADMIN_TOKEN_STORAGE_KEY, KITCHEN_TOKEN_STORAGE_KEY, KILN_TOKEN_KEY, GUEST_TOKEN_STORAGE_KEY];
const VISITOR_ID_STORAGE_KEY = "site-visitor-id";
// the admin page is tyler's, and the kiosk's /display runs all day on displaytop
// the old live section pages only forward to opiumden.live, which counts the view itself
const UNTRACKED_PATH_PREFIXES = ["/admin", "/display", "/opium-den/live"];
// the id for this page load, for when storage is blocked
let sessionVisitorId = "";

/**
 * this browser's random visitor id, made once and kept in localStorage.
 *
 * @returns the id, a uuid.
 */
function visitorId(): string {
  try {
    const stored = window.localStorage.getItem(VISITOR_ID_STORAGE_KEY);
    if (stored) return stored;
    const created = sessionVisitorId || crypto.randomUUID();
    window.localStorage.setItem(VISITOR_ID_STORAGE_KEY, created);
    return created;
  } catch {
    sessionVisitorId ||= crypto.randomUUID();
    return sessionVisitorId;
  }
}

/**
 * the first live login token this browser holds.
 *
 * @returns the token, or null when nobody's logged in.
 */
function loginToken(): string | null {
  try {
    for (const key of LOGIN_TOKEN_KEYS) {
      const token = window.localStorage.getItem(key);
      if (token && !isTokenExpired(token)) return token;
    }
  } catch {
    // blocked storage holds no logins
  }
  return null;
}

/**
 * sends a page view on every page load and client-side navigation. renders nothing.
 * only in production builds, so working on the site locally doesn't count as traffic.
 *
 * @param {string} [props.pathPrefix] - goes in front of the path, to tell opiumden.live's pages from the main site's.
 */
export default function PageViewTracker({ pathPrefix = "" }: { pathPrefix?: string }) {
  const pathname = usePathname();
  // the referrer only means something on the first page of a visit
  const sentFirst = useRef(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (UNTRACKED_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return;
    const referrer = sentFirst.current ? null : document.referrer || null;
    sentFirst.current = true;
    sendPageView(
      { visitor_id: visitorId(), path: `${pathPrefix}${pathname}`, referrer, nickname: readChatNickname() || null },
      loginToken()
    );
  }, [pathname, pathPrefix]);

  return null;
}
