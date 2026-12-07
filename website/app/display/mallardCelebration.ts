import type { MallardCelebration } from "./mallardApi";

/**
 * where a mallard celebration is at a given moment: how far the number has
 * ticked and when it next moves. times are on the backend's clock, so callers
 * shift their own clock by the offset they measured first.
 */

/**
 * how many quacks have sounded by a moment.
 * @param celebration - the celebration.
 * @param nowMs - the moment, backend clock.
 * @returns 0 before the first quack, up to celebration.quacks.
 */
function quacksSoFar(celebration: MallardCelebration, nowMs: number): number {
  if (nowMs < celebration.start_ms) return 0;
  const sounded = Math.floor((nowMs - celebration.start_ms) / celebration.quack_interval_ms) + 1;
  return Math.min(celebration.quacks, sounded);
}

/**
 * the number on screen during a celebration: from_count before the first
 * quack, then a step per quack, landing on to_count with the last one. a jump
 * bigger than the quacks steps more than one mallard at a time.
 * @param celebration - the celebration.
 * @param nowMs - the moment, backend clock.
 * @returns the count to show.
 */
export function celebrationCountAt(celebration: MallardCelebration, nowMs: number): number {
  const { from_count: from, to_count: to, quacks } = celebration;
  if (quacks <= 0) return to;
  return from + Math.round(((to - from) * quacksSoFar(celebration, nowMs)) / quacks);
}

/**
 * when the number next changes.
 * @param celebration - the celebration.
 * @param nowMs - the moment, backend clock.
 * @returns the next quack's time (backend clock), or null once the last one's sounded.
 */
export function nextQuackAtMs(celebration: MallardCelebration, nowMs: number): number | null {
  const sounded = quacksSoFar(celebration, nowMs);
  if (sounded >= celebration.quacks) return null;
  return celebration.start_ms + sounded * celebration.quack_interval_ms;
}
