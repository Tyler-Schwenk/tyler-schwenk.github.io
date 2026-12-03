/**
 * links to a moment in a recorded set: the set page with ?t=1:23:45, which opens with the
 * set ready to play from there.
 */

/** the set page's query param for the moment to play from. */
export const MOMENT_PARAM = "t";

const MOMENT_PATTERN = /^(?:(\d+):)?(\d{1,2}):(\d{1,2})$|^(\d+)s?$/;
const S_PER_MIN = 60;
const S_PER_HOUR = 3600;

/**
 * reads a ?t= value: "1:23:45", "23:45", or plain seconds ("5025" or "5025s").
 *
 * @param {string | null} raw - the query value.
 * @returns {number | null} seconds, or null when it's missing or not a time.
 */
export function parseMoment(raw: string | null): number | null {
  const match = raw ? MOMENT_PATTERN.exec(raw.trim()) : null;
  if (!match) return null;
  const [, hours, minutes, seconds, plainSeconds] = match;
  if (plainSeconds !== undefined) return Number(plainSeconds);
  return Number(hours ?? 0) * S_PER_HOUR + Number(minutes) * S_PER_MIN + Number(seconds);
}

/**
 * a moment as a ?t= value: "1:23:45", or "23:45" under an hour.
 *
 * @param {number} seconds - the moment.
 * @returns {string} the value.
 */
export function formatMoment(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(whole / S_PER_HOUR);
  const minutes = Math.floor((whole % S_PER_HOUR) / S_PER_MIN);
  const secs = String(whole % S_PER_MIN).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${secs}` : `${minutes}:${secs}`;
}

/**
 * a link to a moment in a set, to share.
 *
 * @param {string} origin - the site, like "https://tyler-schwenk.com".
 * @param {string} pagePath - the set page's path with its ?id=, from djSetPagePath.
 * @param {number} seconds - the moment; under a second is just the set.
 * @returns {string} the full link.
 */
export function momentUrl(origin: string, pagePath: string, seconds: number): string {
  const base = `${origin}${pagePath}`;
  return seconds < 1 ? base : `${base}&${MOMENT_PARAM}=${formatMoment(seconds)}`;
}
