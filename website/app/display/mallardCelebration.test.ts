import { describe, expect, it } from "vitest";
import type { MallardCelebration } from "./mallardApi";
import { celebrationCountAt, nextQuackAtMs } from "./mallardCelebration";

const START_MS = 10_000;
const INTERVAL_MS = 600;

function celebration(from: number, to: number, quacks: number): MallardCelebration {
  return {
    id: START_MS - 2500,
    from_count: from,
    to_count: to,
    quacks,
    start_ms: START_MS,
    quack_interval_ms: INTERVAL_MS,
    end_ms: START_MS + quacks * INTERVAL_MS + 4000,
  };
}

describe("celebrationCountAt", () => {
  it("holds the old count until the first quack", () => {
    expect(celebrationCountAt(celebration(990, 993, 3), START_MS - 1)).toBe(990);
  });

  it("steps one mallard per quack", () => {
    const c = celebration(990, 993, 3);
    expect(celebrationCountAt(c, START_MS)).toBe(991);
    expect(celebrationCountAt(c, START_MS + INTERVAL_MS)).toBe(992);
    expect(celebrationCountAt(c, START_MS + 2 * INTERVAL_MS)).toBe(993);
    expect(celebrationCountAt(c, START_MS + 60_000)).toBe(993);
  });

  it("takes bigger steps when the jump is past the quack cap", () => {
    const c = celebration(100, 600, 25);
    expect(celebrationCountAt(c, START_MS)).toBe(120);
    expect(celebrationCountAt(c, START_MS + 24 * INTERVAL_MS)).toBe(600);
  });
});

describe("nextQuackAtMs", () => {
  it("points at the next quack, then null after the last", () => {
    const c = celebration(1, 3, 2);
    expect(nextQuackAtMs(c, 0)).toBe(START_MS);
    expect(nextQuackAtMs(c, START_MS)).toBe(START_MS + INTERVAL_MS);
    expect(nextQuackAtMs(c, START_MS + INTERVAL_MS)).toBeNull();
  });
});
