import { describe, expect, it } from "vitest";
import type { DjSet } from "@/app/opium-den/djApi";
import { replayAfter, replayAt } from "./replayRotation";

const MS_PER_S = 1000;
const LENGTHS_S = [600, 3600, 1800, 7200, 900];
const ROUND_S = LENGTHS_S.reduce((sum, length) => sum + length, 0);
const ROUND_START_MS = 100000 * ROUND_S * MS_PER_S;
const SETS = LENGTHS_S.map((duration_s, i) => ({ id: i + 1, duration_s }) as DjSet);

/** the set ids in the order they come on over one round, checked every 10 s. */
function roundOrder(round: number): number[] {
  const ids: number[] = [];
  for (let s = 0; s < ROUND_S; s += 10) {
    const id = replayAt(SETS, ROUND_START_MS + (round * ROUND_S + s) * MS_PER_S)?.set.id;
    if (id !== undefined && ids.at(-1) !== id) ids.push(id);
  }
  return ids;
}

describe("replayAt", () => {
  it("plays every set once a round, in a different order over time", () => {
    const orders = [0, 1, 2, 3].map(roundOrder);
    orders.forEach((order) => expect([...order].sort()).toEqual([1, 2, 3, 4, 5]));
    expect(new Set(orders.map(String)).size).toBeGreaterThan(1);
  });

  it("starts each round at the top of a set and moves along with the clock", () => {
    const start = replayAt(SETS, ROUND_START_MS);
    const later = replayAt(SETS, ROUND_START_MS + 60 * MS_PER_S);
    expect(start?.positionS).toBe(0);
    expect(later).toEqual({ set: start?.set, positionS: 60 });
  });

  it("has nothing on without any sets", () => {
    expect(replayAt([], ROUND_START_MS)).toBeNull();
  });
});

describe("replayAfter", () => {
  const [first, second] = roundOrder(0);
  const firstLengthS = LENGTHS_S[first - 1];

  it("joins what's on once the clock has moved on", () => {
    const next = replayAfter(SETS, first, ROUND_START_MS + (firstLengthS + 5) * MS_PER_S);
    expect(next?.set.id).toBe(second);
    expect(next?.positionS).toBeCloseTo(5);
  });

  it("starts the next set from the top when the audio ends before the clock does", () => {
    const next = replayAfter(SETS, first, ROUND_START_MS + 60 * MS_PER_S);
    expect(next?.set.id).toBe(second);
    expect(next?.positionS).toBe(0);
  });
});
