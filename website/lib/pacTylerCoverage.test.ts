import { describe, expect, it } from "vitest";
import { tierColor } from "./pacTylerCoverage";

describe("tierColor", () => {
  it("gives each of the first tiers its own color", () => {
    const colors = [1, 2, 3, 4].map(tierColor);
    expect(new Set(colors).size).toBe(4);
  });

  it("wraps around once the tiers outnumber the colors", () => {
    expect(tierColor(5)).toBe(tierColor(1));
  });
});
