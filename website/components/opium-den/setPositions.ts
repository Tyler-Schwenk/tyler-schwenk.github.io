/**
 * where each recorded set was left off, kept in this browser so playing it again picks up
 * there. sets run 1-3 hours, so losing your place to a closed tab hurts.
 */

/** one set's saved place: seconds in, and when it was saved (ms since the epoch). */
export type SavedPosition = { s: number; at: number };

/** every saved place, by player track id ("set-3"). */
export type SavedPositions = Record<string, SavedPosition>;

const STORAGE_KEY = "den-set-positions";
// this close to the start there's nothing worth picking up
export const MIN_RESUME_S = 30;
// this close to the end it's finished, so next time it starts over
export const FINISHED_WITHIN_S = 30;
// the most sets remembered; the longest untouched go first
export const MAX_SAVED_POSITIONS = 50;

/**
 * a saved list with one set's place updated: set, or dropped when it's near the start or the
 * end. keeps only the MAX_SAVED_POSITIONS most recently saved.
 *
 * @param {SavedPositions} saved - the list so far.
 * @param {string} trackId - the set's track id.
 * @param {number} positionS - where it's got to.
 * @param {number} durationS - how long it is.
 * @param {number} nowMs - now, to order them by.
 * @returns {SavedPositions} the new list.
 */
export function withPosition(
  saved: SavedPositions,
  trackId: string,
  positionS: number,
  durationS: number,
  nowMs: number
): SavedPositions {
  const rest = Object.entries(saved).filter(([id]) => id !== trackId);
  const keep = positionS >= MIN_RESUME_S && positionS < durationS - FINISHED_WITHIN_S;
  const entries = keep ? [...rest, [trackId, { s: positionS, at: nowMs }] as const] : rest;
  const newest = [...entries].sort(([, a], [, b]) => b.at - a.at).slice(0, MAX_SAVED_POSITIONS);
  return Object.fromEntries(newest);
}

/**
 * every saved place, or none if storage's empty, unreadable or blocked.
 *
 * @returns {SavedPositions} the list.
 */
function readPositions(): SavedPositions {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? (parsed as SavedPositions) : {};
  } catch (err) {
    console.warn("couldn't read saved set positions, starting sets from the top", err);
    return {};
  }
}

/**
 * where a set was left off in this browser.
 *
 * @param {string} trackId - the set's track id.
 * @returns {number | null} seconds in, or null if it wasn't (or it was finished).
 */
export function loadSetPosition(trackId: string): number | null {
  const saved = readPositions()[trackId];
  return saved && Number.isFinite(saved.s) ? saved.s : null;
}

/**
 * remembers where a set's got to (or forgets it, near the start or end).
 *
 * @param {string} trackId - the set's track id.
 * @param {number} positionS - where it's got to.
 * @param {number} durationS - how long it is.
 *
 * Side effects: writes localStorage. a full or blocked storage just means it isn't remembered.
 */
export function saveSetPosition(trackId: string, positionS: number, durationS: number): void {
  try {
    const next = withPosition(readPositions(), trackId, positionS, durationS, Date.now());
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch (err) {
    console.warn("couldn't save where this set's got to, it'll start from the top next time", err);
  }
}
