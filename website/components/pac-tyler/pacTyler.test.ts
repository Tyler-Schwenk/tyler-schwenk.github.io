import { describe, expect, it } from "vitest";
import { FILTER_MODE_ALL, FILTER_MODE_MONTH, FILTER_MODE_YEAR } from "./constants";
import { haversineMeters } from "./geo";
import { buildRangeOptions, buildRangeStats, filterActivitiesByRange, formatIsoDate, parseIsoDate } from "./ranges";
import { buildAxisScale, buildTickIndices, getMonthKey } from "./series";
import type { ActivityDatasetEntry } from "./types";

const METERS_PER_MILE = 1609.34;
const METERS_PER_DEGREE_LAT_MIN = 110_000;
const METERS_PER_DEGREE_LAT_MAX = 112_000;
const TICK_TEST_POINT_COUNT = 40;
// three years of months: the regular spacing lands one short of the end
const TICK_CROWDED_POINT_COUNT = 37;

const ride = (date: string, distanceMi: number): ActivityDatasetEntry => ({
  activity_id: date,
  date,
  distance_m: distanceMi * METERS_PER_MILE,
  distance_mi: distanceMi,
});

const RIDES = [ride("2024-12-30T10:00:00Z", 10), ride("2025-01-02T10:00:00Z", 20), ride("2025-01-04T10:00:00Z", 5)];

describe("haversineMeters", () => {
  it("is zero for the same point", () => {
    expect(haversineMeters([-117.16, 32.71], [-117.16, 32.71])).toBe(0);
  });

  it("measures about 111 km for one degree of latitude", () => {
    const meters = haversineMeters([0, 0], [0, 1]);
    expect(meters).toBeGreaterThan(METERS_PER_DEGREE_LAT_MIN);
    expect(meters).toBeLessThan(METERS_PER_DEGREE_LAT_MAX);
  });
});

describe("dates", () => {
  it("rejects a bad date", () => {
    expect(parseIsoDate("not a date")).toBeNull();
  });

  it("round trips a date to its day", () => {
    expect(formatIsoDate(parseIsoDate("2025-03-09T23:59:00Z")!)).toBe("2025-03-09");
  });

  it("builds zero padded utc month keys", () => {
    expect(getMonthKey(new Date("2025-03-09T00:00:00Z"))).toBe("2025-03");
  });
});

describe("buildRangeOptions", () => {
  it("lists the years and months that have rides, oldest first", () => {
    expect(buildRangeOptions(RIDES)).toEqual({ years: [2024, 2025], months: ["2024-12", "2025-01"] });
  });
});

describe("filterActivitiesByRange", () => {
  it("keeps everything for all time", () => {
    expect(filterActivitiesByRange(RIDES, FILTER_MODE_ALL, null, null)).toHaveLength(3);
  });

  it("filters to a year", () => {
    expect(filterActivitiesByRange(RIDES, FILTER_MODE_YEAR, 2025, null)).toHaveLength(2);
  });

  it("filters to a month", () => {
    expect(filterActivitiesByRange(RIDES, FILTER_MODE_MONTH, null, "2024-12")).toHaveLength(1);
  });

  it("returns nothing when the picked year or month isn't set", () => {
    expect(filterActivitiesByRange(RIDES, FILTER_MODE_YEAR, null, null)).toEqual([]);
    expect(filterActivitiesByRange(RIDES, FILTER_MODE_MONTH, null, null)).toEqual([]);
  });
});

describe("buildRangeStats", () => {
  it("is null with no rides", () => {
    expect(buildRangeStats([])).toBeNull();
  });

  it("totals miles and averages over the days from first to last ride", () => {
    const stats = buildRangeStats(RIDES)!;
    expect(stats.totalMiles).toBe(35);
    expect(stats.activityCount).toBe(3);
    expect(stats.longestRide).toBe(20);
    expect(stats.startDate).toBe("2024-12-30");
    expect(stats.endDate).toBe("2025-01-04");
    // 6 days inclusive
    expect(stats.averageMilesPerDay).toBeCloseTo(35 / 6);
  });

  it("counts a single ride as one day", () => {
    expect(buildRangeStats([ride("2025-01-02T10:00:00Z", 8)])!.averageMilesPerDay).toBe(8);
  });
});

describe("chart helpers", () => {
  it("rounds the axis up to a friendly step", () => {
    expect(buildAxisScale(470)).toEqual({ max: 500, ticks: [0, 100, 200, 300, 400, 500] });
  });

  it("keeps an axis for an empty series", () => {
    const scale = buildAxisScale(0);
    expect(scale.max).toBeGreaterThan(0);
    expect(scale.ticks[0]).toBe(0);
  });

  it("puts a tick on the first and last point", () => {
    const ticks = buildTickIndices(TICK_TEST_POINT_COUNT);
    expect(ticks[0]).toBe(0);
    expect(ticks[ticks.length - 1]).toBe(TICK_TEST_POINT_COUNT - 1);
  });

  it("moves the last regular tick instead of crowding the end", () => {
    const ticks = buildTickIndices(TICK_CROWDED_POINT_COUNT);
    const gaps = ticks.slice(1).map((tick, index) => tick - ticks[index]);
    expect(ticks[ticks.length - 1]).toBe(TICK_CROWDED_POINT_COUNT - 1);
    expect(Math.min(...gaps)).toBeGreaterThan(1);
  });

  it("ticks the only point of a one point chart", () => {
    expect(buildTickIndices(1)).toEqual([0]);
  });
});
