import { FILTER_MODE_ALL, FILTER_MODE_MONTH, FILTER_MODE_YEAR, MILLISECONDS_PER_DAY } from "./constants";
import { getMonthKey } from "./series";
import { ActivityDatasetEntry, FilterMode, RangeStats } from "./types";

/**
 * Parse an ISO date string into a Date object.
 *
 * @param value - ISO date string.
 * @returns Parsed date or null if invalid.
 */
export const parseIsoDate = (value: string): Date | null => {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed;
};

/**
 * Format a date as YYYY-MM-DD in UTC.
 *
 * @param date - Date object.
 * @returns Formatted date string.
 */
export const formatIsoDate = (date: Date): string => date.toISOString().split("T")[0];

/**
 * Build available year and month options from activity data.
 *
 * @param activities - Activity dataset entries.
 * @returns Available years and months sorted ascending.
 */
export const buildRangeOptions = (
  activities: ActivityDatasetEntry[]
): { years: number[]; months: string[] } => {
  const years = new Set<number>();
  const months = new Set<string>();

  for (const activity of activities) {
    const parsedDate = parseIsoDate(activity.date);
    if (!parsedDate) {
      continue;
    }

    years.add(parsedDate.getUTCFullYear());
    months.add(getMonthKey(parsedDate));
  }

  return {
    years: Array.from(years).sort((a, b) => a - b),
    months: Array.from(months).sort(),
  };
};

/**
 * Filter activities by a selected range.
 *
 * @param activities - Activity dataset entries.
 * @param mode - Selected filter mode.
 * @param selectedYear - Selected year (if applicable).
 * @param selectedMonth - Selected month key (if applicable).
 * @returns Filtered activity list.
 */
export const filterActivitiesByRange = (
  activities: ActivityDatasetEntry[],
  mode: FilterMode,
  selectedYear: number | null,
  selectedMonth: string | null
): ActivityDatasetEntry[] => {
  if (mode === FILTER_MODE_ALL) {
    return activities;
  }

  if (mode === FILTER_MODE_YEAR && selectedYear !== null) {
    return activities.filter((activity) => {
      const parsedDate = parseIsoDate(activity.date);
      return parsedDate ? parsedDate.getUTCFullYear() === selectedYear : false;
    });
  }

  if (mode === FILTER_MODE_MONTH && selectedMonth) {
    return activities.filter((activity) => {
      const parsedDate = parseIsoDate(activity.date);
      return parsedDate ? getMonthKey(parsedDate) === selectedMonth : false;
    });
  }

  return [];
};

/**
 * Calculate summary stats for a filtered activity set.
 *
 * @param activities - Filtered activity dataset entries.
 * @returns Range stats or null when no activities exist.
 */
export const buildRangeStats = (activities: ActivityDatasetEntry[]): RangeStats | null => {
  if (activities.length === 0) {
    return null;
  }

  let totalMiles = 0;
  let longestRide = 0;
  let minTime: number | null = null;
  let maxTime: number | null = null;

  for (const activity of activities) {
    totalMiles += activity.distance_mi;
    if (activity.distance_mi > longestRide) {
      longestRide = activity.distance_mi;
    }

    const parsedDate = parseIsoDate(activity.date);
    if (!parsedDate) {
      continue;
    }

    const timestamp = parsedDate.getTime();
    minTime = minTime === null ? timestamp : Math.min(minTime, timestamp);
    maxTime = maxTime === null ? timestamp : Math.max(maxTime, timestamp);
  }

  if (minTime === null || maxTime === null) {
    return null;
  }

  const startDate = new Date(minTime);
  const endDate = new Date(maxTime);
  const startDay = Date.UTC(
    startDate.getUTCFullYear(),
    startDate.getUTCMonth(),
    startDate.getUTCDate()
  );
  const endDay = Date.UTC(
    endDate.getUTCFullYear(),
    endDate.getUTCMonth(),
    endDate.getUTCDate()
  );
  const daySpan = Math.max(1, Math.floor((endDay - startDay) / MILLISECONDS_PER_DAY) + 1);
  const averageMilesPerDay = totalMiles / daySpan;

  return {
    totalMiles,
    activityCount: activities.length,
    longestRide,
    averageMilesPerDay,
    startDate: formatIsoDate(startDate),
    endDate: formatIsoDate(endDate),
  };
};
