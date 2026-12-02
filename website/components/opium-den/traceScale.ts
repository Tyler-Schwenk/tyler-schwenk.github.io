// the length that always sits at least halfway along, so one very long set can't squash
// the usual ones
const PIVOT_S = 5400;
const PIVOT_SHARE = 0.5;
// marks on the time ruler: every half hour, but on a squeezed second half only on the
// hour, and none within an hour of the pivot: the labels would run into each other
const RULER_STEP_S = 1800;
const RULER_SQUEEZED_STEP_S = 3600;

/**
 * whether the scale bends: only when the longest set would push the pivot short of halfway.
 *
 * @param {number} longestS - the longest listed set's length.
 * @returns {boolean} true if it does.
 */
function isBent(longestS: number): boolean {
  return PIVOT_S < longestS * PIVOT_SHARE;
}

/**
 * how far along the set list's scale a length sits, as a share of the longest set's
 * width. plain to scale while 1:30 lands at halfway or later; past that it bends there,
 * with everything up to 1:30 to scale over the first half, and 1:30 to the longest set to
 * scale over the second.
 *
 * @param {number} seconds - the length.
 * @param {number} longestS - the longest listed set's length.
 * @returns {number} 0 to 1.
 */
export function traceShare(seconds: number, longestS: number): number {
  if (longestS <= 0) return 1;
  const clamped = Math.min(seconds, longestS);
  if (!isBent(longestS)) return clamped / longestS;
  if (clamped <= PIVOT_S) return (clamped / PIVOT_S) * PIVOT_SHARE;
  return PIVOT_SHARE + ((clamped - PIVOT_S) / (longestS - PIVOT_S)) * (1 - PIVOT_SHARE);
}

/**
 * a length on the scale as a css length: its share, times --den-trace-scale (set by the
 * list, so the longest set leaves room for its length label).
 *
 * @param {number} seconds - the length.
 * @param {number} longestS - the longest listed set's length.
 * @returns {string} a css calc().
 */
export function traceWidth(seconds: number, longestS: number): string {
  return `calc(var(--den-trace-scale) * ${traceShare(seconds, longestS).toFixed(4)})`;
}

/**
 * where the time ruler's marks go, from 0 to the longest set's length.
 *
 * @param {number} longestS - the longest listed set's length.
 * @returns {number[]} the marks, in seconds.
 */
export function rulerMarks(longestS: number): number[] {
  const marks: number[] = [];
  for (let s = 0; s <= longestS; s += RULER_STEP_S) {
    const squeezed = isBent(longestS) && s > PIVOT_S;
    const hasRoom = s % RULER_SQUEEZED_STEP_S === 0 && s - PIVOT_S >= RULER_SQUEEZED_STEP_S;
    if (!squeezed || hasRoom) marks.push(s);
  }
  return marks;
}
