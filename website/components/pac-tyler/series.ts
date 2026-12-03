import { CHART_MIN_AXIS_MILES, CHART_NICE_STEPS, CHART_X_TICK_COUNT, CHART_Y_TICK_TARGET, DAYS_PER_WEEK, DAY_INCREMENT, DAY_LABEL_FORMATTER, MONTH_INDEX_OFFSET, MONTH_LABEL_FORMATTER, MONTH_LABEL_INTERVAL } from "./constants";
import { formatIsoDate, parseIsoDate } from "./ranges";
import { ActivityDatasetEntry, MonthlyDistancePoint } from "./types";

/**
 * Build a month key in YYYY-MM format using UTC.
 *
 * @param date - Date object.
 * @returns Month key in YYYY-MM format.
 */
export const getMonthKey = (date: Date): string => {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + MONTH_INDEX_OFFSET).padStart(2, "0");
  return `${year}-${month}`;
};

/**
 * Format a month label for chart display.
 *
 * @param year - Four-digit year.
 * @param monthIndex - Zero-based month index.
 * @returns Human-readable month label.
 */
export const formatMonthLabel = (year: number, monthIndex: number): string => {
  const date = new Date(Date.UTC(year, monthIndex, 1));
  return MONTH_LABEL_FORMATTER.format(date);
};

/**
 * Format a YYYY-MM month key for display.
 *
 * @param monthKey - Month key string.
 * @returns Human-readable month label.
 */
export const formatMonthKeyLabel = (monthKey: string): string => {
  const [yearValue, monthValue] = monthKey.split("-");
  const year = Number(yearValue);
  const monthIndex = Number(monthValue) - MONTH_INDEX_OFFSET;
  if (!Number.isFinite(year) || !Number.isFinite(monthIndex)) {
    return monthKey;
  }

  return formatMonthLabel(year, monthIndex);
};

/**
 * Parse a YYYY-MM month key into year and month index.
 *
 * @param monthKey - Month key string.
 * @returns Parsed year and month index or null.
 */
export const parseMonthKey = (
  monthKey: string
): { year: number; monthIndex: number } | null => {
  const [yearValue, monthValue] = monthKey.split("-");
  const year = Number(yearValue);
  const monthIndex = Number(monthValue) - MONTH_INDEX_OFFSET;

  if (!Number.isFinite(year) || !Number.isFinite(monthIndex)) {
    return null;
  }

  return { year, monthIndex };
};

/**
 * Build daily distance totals for a specific month.
 *
 * @param activities - Activity dataset entries.
 * @param selectedMonth - Selected month key.
 * @returns Daily distance series.
 */
export const buildDailyDistanceSeries = (
  activities: ActivityDatasetEntry[],
  selectedMonth: string | null
): MonthlyDistancePoint[] => {
  if (!selectedMonth) {
    return [];
  }

  const parsedMonth = parseMonthKey(selectedMonth);
  if (!parsedMonth) {
    return [];
  }

  const { year, monthIndex } = parsedMonth;
  const start = new Date(Date.UTC(year, monthIndex, 1));
  const end = new Date(Date.UTC(year, monthIndex + DAY_INCREMENT, 0));
  const dailyTotals = new Map<string, number>();

  for (const activity of activities) {
    const parsedDate = parseIsoDate(activity.date);
    if (!parsedDate) {
      continue;
    }

    if (
      parsedDate.getUTCFullYear() !== year ||
      parsedDate.getUTCMonth() !== monthIndex
    ) {
      continue;
    }

    const dayKey = formatIsoDate(parsedDate);
    dailyTotals.set(dayKey, (dailyTotals.get(dayKey) ?? 0) + activity.distance_mi);
  }

  const series: MonthlyDistancePoint[] = [];
  for (
    let current = new Date(start);
    current <= end;
    current = new Date(
      Date.UTC(
        current.getUTCFullYear(),
        current.getUTCMonth(),
        current.getUTCDate() + DAY_INCREMENT
      )
    )
  ) {
    const dayKey = formatIsoDate(current);
    series.push({
      monthKey: dayKey,
      label: DAY_LABEL_FORMATTER.format(current),
      miles: dailyTotals.get(dayKey) ?? 0,
    });
  }

  return series;
};

/**
 * Build weekly distance totals for a specific month.
 *
 * @param activities - Activity dataset entries.
 * @param selectedMonth - Selected month key.
 * @returns Weekly distance series.
 */
export const buildWeeklyDistanceSeries = (
  activities: ActivityDatasetEntry[],
  selectedMonth: string | null
): MonthlyDistancePoint[] => {
  if (!selectedMonth) {
    return [];
  }

  const parsedMonth = parseMonthKey(selectedMonth);
  if (!parsedMonth) {
    return [];
  }

  const { year, monthIndex } = parsedMonth;
  const start = new Date(Date.UTC(year, monthIndex, 1));
  const end = new Date(Date.UTC(year, monthIndex + DAY_INCREMENT, 0));
  const dailyTotals = new Map<string, number>();

  for (const activity of activities) {
    const parsedDate = parseIsoDate(activity.date);
    if (!parsedDate) {
      continue;
    }

    if (
      parsedDate.getUTCFullYear() !== year ||
      parsedDate.getUTCMonth() !== monthIndex
    ) {
      continue;
    }

    const dayKey = formatIsoDate(parsedDate);
    dailyTotals.set(dayKey, (dailyTotals.get(dayKey) ?? 0) + activity.distance_mi);
  }

  const series: MonthlyDistancePoint[] = [];
  for (
    let weekStart = new Date(start);
    weekStart <= end;
    weekStart = new Date(
      Date.UTC(
        weekStart.getUTCFullYear(),
        weekStart.getUTCMonth(),
        weekStart.getUTCDate() + DAYS_PER_WEEK
      )
    )
  ) {
    const weekEndCandidate = new Date(
      Date.UTC(
        weekStart.getUTCFullYear(),
        weekStart.getUTCMonth(),
        weekStart.getUTCDate() + DAYS_PER_WEEK - DAY_INCREMENT
      )
    );
    const weekEnd = weekEndCandidate > end ? end : weekEndCandidate;
    let miles = 0;

    for (
      let current = new Date(weekStart);
      current <= weekEnd;
      current = new Date(
        Date.UTC(
          current.getUTCFullYear(),
          current.getUTCMonth(),
          current.getUTCDate() + DAY_INCREMENT
        )
      )
    ) {
      const dayKey = formatIsoDate(current);
      miles += dailyTotals.get(dayKey) ?? 0;
    }

    series.push({
      monthKey: `week-${formatIsoDate(weekStart)}`,
      label: `${DAY_LABEL_FORMATTER.format(weekStart)}–${weekEnd.getUTCDate()}`,
      miles,
    });
  }

  return series;
};

/**
 * Build monthly distance totals from activity data.
 *
 * @param activities - Activity dataset entries.
 * @returns Monthly distance series.
 */
export const buildMonthlyDistanceSeries = (
  activities: ActivityDatasetEntry[]
): MonthlyDistancePoint[] => {
  const totals = new Map<string, number>();
  let minTime: number | null = null;
  let maxTime: number | null = null;

  for (const activity of activities) {
    const parsedDate = parseIsoDate(activity.date);
    if (!parsedDate) {
      continue;
    }

    const timestamp = parsedDate.getTime();
    minTime = minTime === null ? timestamp : Math.min(minTime, timestamp);
    maxTime = maxTime === null ? timestamp : Math.max(maxTime, timestamp);

    const monthKey = getMonthKey(parsedDate);
    const currentMiles = totals.get(monthKey) ?? 0;
    totals.set(monthKey, currentMiles + activity.distance_mi);
  }

  if (minTime === null || maxTime === null) {
    return [];
  }

  const minDate = new Date(minTime);
  const maxDate = new Date(maxTime);
  const series: MonthlyDistancePoint[] = [];
  const start = new Date(Date.UTC(minDate.getUTCFullYear(), minDate.getUTCMonth(), 1));
  const end = new Date(Date.UTC(maxDate.getUTCFullYear(), maxDate.getUTCMonth(), 1));

  for (
    let current = new Date(start);
    current <= end;
    current = new Date(
      Date.UTC(current.getUTCFullYear(), current.getUTCMonth() + MONTH_LABEL_INTERVAL, 1)
    )
  ) {
    const monthKey = getMonthKey(current);
    const miles = totals.get(monthKey) ?? 0;
    series.push({
      monthKey,
      label: formatMonthLabel(current.getUTCFullYear(), current.getUTCMonth()),
      miles,
    });
  }

  return series;
};

/**
 * Pick a y axis for a bar chart: a round top value and evenly spaced gridlines up to it.
 *
 * the step is the smallest friendly one (1, 2, 2.5 or 5 times a power of ten) that covers
 * the data in about CHART_Y_TICK_TARGET steps, so labels read 0, 100, 200 rather than
 * 0, 94, 188.
 *
 * @param maxMiles - Largest value in the series.
 * @returns The axis top and its tick values, starting at 0.
 */
export const buildAxisScale = (maxMiles: number): { max: number; ticks: number[] } => {
  const safeMax = Math.max(maxMiles, CHART_MIN_AXIS_MILES);
  const roughStep = safeMax / CHART_Y_TICK_TARGET;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const multiplier =
    CHART_NICE_STEPS.find((candidate) => candidate * magnitude >= roughStep) ??
    CHART_NICE_STEPS[CHART_NICE_STEPS.length - 1];
  const step = multiplier * magnitude;
  const tickCount = Math.ceil(safeMax / step);
  const ticks = Array.from({ length: tickCount + 1 }, (_, index) => index * step);

  return { max: tickCount * step, ticks };
};

/**
 * Build evenly spaced x-axis tick indices.
 *
 * @param count - Number of data points.
 * @returns X-axis tick indices.
 */
export const buildTickIndices = (count: number): number[] => {
  if (count <= 1) {
    return [0];
  }

  const tickCount = Math.min(CHART_X_TICK_COUNT, count);
  const step = Math.max(1, Math.floor((count - 1) / (tickCount - 1)));
  const indices: number[] = [];

  for (let index = 0; index < count; index += step) {
    indices.push(index);
  }

  // the last point always gets a tick. if the regular spacing already landed close to it,
  // move that tick rather than adding one, or the two labels overlap
  const lastIndex = count - 1;
  const lastTick = indices[indices.length - 1];
  if (lastTick !== lastIndex && lastIndex - lastTick < step / 2 && indices.length > 1) {
    indices[indices.length - 1] = lastIndex;
  } else if (lastTick !== lastIndex) {
    indices.push(lastIndex);
  }

  return indices;
};
