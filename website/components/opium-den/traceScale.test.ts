import { describe, expect, it } from "vitest";
import { rulerMarks, traceShare } from "./traceScale";

const MIN_S = 60;
const FIVE_HOURS_S = 300 * MIN_S;

describe("traceShare", () => {
  it("puts 1:30 at halfway when the longest set is long, and each side to scale", () => {
    expect(traceShare(90 * MIN_S, FIVE_HOURS_S)).toBe(0.5);
    expect(traceShare(45 * MIN_S, FIVE_HOURS_S)).toBe(0.25);
    expect(traceShare(195 * MIN_S, FIVE_HOURS_S)).toBe(0.75);
    expect(traceShare(FIVE_HOURS_S, FIVE_HOURS_S)).toBe(1);
  });

  it("stays plain to scale when 1:30 is already past halfway", () => {
    expect(traceShare(30 * MIN_S, 120 * MIN_S)).toBe(0.25);
    expect(traceShare(90 * MIN_S, 120 * MIN_S)).toBe(0.75);
  });
});

describe("rulerMarks", () => {
  it("thins out past 1:30 only when that side's squeezed", () => {
    expect(rulerMarks(FIVE_HOURS_S).map((s) => s / MIN_S)).toEqual([0, 30, 60, 90, 180, 240, 300]);
    expect(rulerMarks(150 * MIN_S).map((s) => s / MIN_S)).toEqual([0, 30, 60, 90, 120, 150]);
  });
});
