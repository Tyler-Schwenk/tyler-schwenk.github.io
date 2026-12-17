import { describe, expect, it } from "vitest";
import { justifyRows } from "./justifyRows";

const rowWidth = (sizes: { width: number }[], gap: number) =>
  sizes.reduce((sum, s) => sum + s.width, 0) + gap * (sizes.length - 1);

describe("justifyRows", () => {
  it("stretches a full row to exactly the container width", () => {
    const sizes = justifyRows([1.5, 1.5, 1.5, 1], 1000, 200, 4);
    const firstRow = sizes.slice(0, 4);
    expect(rowWidth(firstRow, 4)).toBe(1000);
    expect(new Set(firstRow.map((s) => s.height)).size).toBe(1);
  });

  it("keeps the last unfilled row at the target height", () => {
    const sizes = justifyRows([1, 1, 1, 1, 1, 1], 1000, 200, 0);
    expect(sizes.slice(0, 5).every((s) => s.height === 200)).toBe(true);
    expect(sizes[5]).toEqual({ width: 200, height: 200 });
  });

  it("shrinks one very wide photo to fit on its own", () => {
    expect(justifyRows([10], 1000, 200, 4)).toEqual([{ width: 1000, height: 100 }]);
  });

  it("returns one size per tile", () => {
    expect(justifyRows([1.3, 0.7, 1.5, 1, 2, 0.8, 1.2], 800, 180, 3)).toHaveLength(7);
    expect(justifyRows([], 800, 180, 3)).toEqual([]);
  });
});
