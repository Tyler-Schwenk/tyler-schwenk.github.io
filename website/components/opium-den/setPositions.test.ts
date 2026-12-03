import { describe, expect, it } from "vitest";
import { FINISHED_WITHIN_S, MAX_SAVED_POSITIONS, MIN_RESUME_S, withPosition } from "./setPositions";

const DURATION_S = 3600;

describe("withPosition", () => {
  it("remembers a place partway through", () => {
    expect(withPosition({}, "set-1", 600, DURATION_S, 5)).toEqual({ "set-1": { s: 600, at: 5 } });
  });

  it("forgets a set near its start or its end", () => {
    const saved = { "set-1": { s: 600, at: 1 } };
    expect(withPosition(saved, "set-1", MIN_RESUME_S - 1, DURATION_S, 2)).toEqual({});
    expect(withPosition(saved, "set-1", DURATION_S - FINISHED_WITHIN_S + 1, DURATION_S, 2)).toEqual({});
  });

  it("keeps only the most recently saved sets", () => {
    let saved = {};
    for (let i = 0; i <= MAX_SAVED_POSITIONS; i += 1) saved = withPosition(saved, `set-${i}`, 600, DURATION_S, i);
    expect(Object.keys(saved)).toHaveLength(MAX_SAVED_POSITIONS);
    expect(saved).not.toHaveProperty("set-0");
  });
});
