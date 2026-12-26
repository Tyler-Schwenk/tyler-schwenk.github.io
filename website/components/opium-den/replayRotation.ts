import type { DjSet } from "@/app/opium-den/djApi";

const MS_PER_S = 1000;

/** the set that's on while nobody's live, and how far into it we are. */
export type Replay = { set: DjSet; positionS: number };

/**
 * a scrambled number for a set in one round of the rotation, to shuffle by. the same
 * everywhere, so every visitor gets the same order.
 */
function shuffleKey(setId: number, round: number): number {
  let hash = Math.imul(setId, 0x9e3779b1) ^ Math.imul(round + 1, 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 16), 0xc2b2ae35);
  return (hash ^ (hash >>> 13)) >>> 0;
}

/**
 * what's on while nobody's live: the sets play back to back around the clock like a radio
 * station, reshuffled each time through them all. it's worked out from the time alone, so
 * everyone's hearing the same moment and a reload lands where it left off. adding or
 * removing a set changes what's on.
 *
 * @param {DjSet[]} sets - the public sets.
 * @param {number} nowMs - now.
 * @returns {Replay | null} what's on, or null with no sets to play.
 */
export function replayAt(sets: DjSet[], nowMs: number): Replay | null {
  const roundS = sets.reduce((sum, set) => sum + set.duration_s, 0);
  if (roundS === 0) return null;
  const nowS = nowMs / MS_PER_S;
  const round = Math.floor(nowS / roundS);
  const order = [...sets].sort((a, b) => shuffleKey(a.id, round) - shuffleKey(b.id, round));

  let positionS = nowS - round * roundS;
  for (const set of order) {
    if (positionS < set.duration_s) return { set, positionS };
    positionS -= set.duration_s;
  }
  return null;
}

/**
 * what to play once a replay's audio ends. usually the clock has just moved on, so it's
 * whatever's on now. if the clock's still on the set that ended (someone skipped ahead, or
 * the recording ran out a moment early), it's the one after it, from the top.
 *
 * @param {DjSet[]} sets - the public sets.
 * @param {number} endedSetId - the set that ended.
 * @param {number} nowMs - now.
 * @returns {Replay | null} what's next, or null with no sets to play.
 */
export function replayAfter(sets: DjSet[], endedSetId: number, nowMs: number): Replay | null {
  const now = replayAt(sets, nowMs);
  if (!now || now.set.id !== endedSetId) return now;
  const leftMs = (now.set.duration_s - now.positionS) * MS_PER_S;
  // a second past the end, clear of rounding
  const next = replayAt(sets, nowMs + leftMs + MS_PER_S);
  return next && { set: next.set, positionS: 0 };
}
