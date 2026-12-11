import { API_BASE } from "@/lib/api";

/**
 * the site's own analytics (pi/docs/services/analytics.md): the page view beacon every
 * page sends, and the summary the admin's analytics tab reads.
 */

/** one page view, as the beacon sends it. */
export interface PageView {
  visitor_id: string;
  path: string;
  referrer: string | null;
  nickname: string | null;
}

/** one day of public traffic, `day` a yyyy-mm-dd date in the admin's timezone. */
export interface AnalyticsDay {
  day: string;
  views: number;
  visitors: number;
}

/** views and distinct visitors for one page, referrer, country or device. */
export interface AnalyticsCount {
  key: string;
  views: number;
  visitors: number;
}

/** someone the site knows by login or den chat name. last_seen is UTC without a zone. */
export interface AnalyticsPerson {
  name: string;
  views: number;
  devices: number;
  last_seen: string;
  last_path: string;
  top_paths: string[];
}

/** the admin tab's numbers. everything but `people` leaves known visitors out. */
export interface AnalyticsSummary {
  days: number;
  views: number;
  visitors: number;
  daily: AnalyticsDay[];
  pages: AnalyticsCount[];
  referrers: AnalyticsCount[];
  countries: AnalyticsCount[];
  devices: AnalyticsCount[];
  people: AnalyticsPerson[];
}

/**
 * sends a page view, fire and forget: analytics never gets in a visitor's way, so
 * failures are dropped.
 *
 * @param view - the page and who's viewing it.
 * @param token - whatever login the browser holds, so the view is labeled with it.
 */
export function sendPageView(view: PageView, token: string | null): void {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  fetch(`${API_BASE}/analytics/views`, {
    method: "POST",
    headers,
    body: JSON.stringify(view),
    keepalive: true,
  }).catch(() => {});
}

/**
 * the summary's path for a range.
 *
 * @param days - how many days back, today included.
 * @returns the path, with this browser's timezone so days split at local midnight.
 */
export function analyticsSummaryPath(days: number): string {
  return `/analytics/summary?days=${days}&tz_offset_min=${new Date().getTimezoneOffset()}`;
}
