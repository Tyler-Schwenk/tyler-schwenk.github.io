"use client";

import { useEffect, useMemo, useState } from "react";
import { fetchActivityDataset } from "./activityData";
import {
  COUNT_FORMATTER,
  FILTER_MODE_ALL,
  FILTER_MODE_MONTH,
  FILTER_MODE_YEAR,
  GRANULARITY_DAILY,
  GRANULARITY_WEEKLY,
  MILES_FORMATTER,
  MONTH_KEY_PATTERN,
  SPAN_DATE_FORMATTER,
} from "./constants";
import { DistanceChart } from "./DistanceChart";
import { RangeStepper } from "./RangeStepper";
import { buildRangeOptions, buildRangeStats, filterActivitiesByRange } from "./ranges";
import { type SegmentOption, SegmentedControl } from "./SegmentedControl";
import {
  buildDailyDistanceSeries,
  buildMonthlyDistanceSeries,
  buildWeeklyDistanceSeries,
  formatMonthKeyLabel,
} from "./series";
import { Stat } from "./Stat";
import type { ActivityDatasetEntry, FilterMode, MonthGranularity, MonthlyDistancePoint } from "./types";

const AVERAGE_DECIMALS = 2;
const RANGE_OPTIONS: SegmentOption<FilterMode>[] = [
  { value: FILTER_MODE_ALL, label: "All time" },
  { value: FILTER_MODE_YEAR, label: "Year" },
  { value: FILTER_MODE_MONTH, label: "Month" },
];
const GRANULARITY_OPTIONS: SegmentOption<MonthGranularity>[] = [
  { value: GRANULARITY_DAILY, label: "Daily" },
  { value: GRANULARITY_WEEKLY, label: "Weekly" },
];

/**
 * The ride log: a range picker (all time, a year or a month), the range's totals, and a
 * bar chart of its miles. Clicking a month's bar opens that month day by day.
 *
 * @returns The ride log section.
 */
export default function ActivityStatsPanel() {
  const [activities, setActivities] = useState<ActivityDatasetEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<FilterMode>(FILTER_MODE_ALL);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const [granularity, setGranularity] = useState<MonthGranularity>(GRANULARITY_DAILY);

  useEffect(() => {
    fetchActivityDataset()
      .then((loaded) => {
        setActivities(loaded);
        // start the year and month pickers on the latest ones
        const options = buildRangeOptions(loaded);
        setSelectedYear(options.years.at(-1) ?? null);
        setSelectedMonth(options.months.at(-1) ?? null);
      })
      .catch((err) => {
        console.error("Error loading activity dataset:", err);
        const reason = err instanceof Error ? err.message : "the request failed";
        setError(`Couldn't load the ride log (${reason}). Try refreshing the page.`);
      });
  }, []);

  const rangeOptions = useMemo(() => buildRangeOptions(activities ?? []), [activities]);

  const filtered = useMemo(
    () => filterActivitiesByRange(activities ?? [], filterMode, selectedYear, selectedMonth),
    [activities, filterMode, selectedYear, selectedMonth]
  );
  const stats = useMemo(() => buildRangeStats(filtered), [filtered]);

  const isMonth = filterMode === FILTER_MODE_MONTH;
  const chartData = useMemo(() => {
    if (!isMonth) return buildMonthlyDistanceSeries(filtered);
    return granularity === GRANULARITY_WEEKLY
      ? buildWeeklyDistanceSeries(filtered, selectedMonth)
      : buildDailyDistanceSeries(filtered, selectedMonth);
  }, [filtered, isMonth, granularity, selectedMonth]);
  const chartTitle = !isMonth
    ? "Miles per month"
    : granularity === GRANULARITY_WEEKLY
      ? "Miles per week"
      : "Miles per day";

  /**
   * Open a month day by day when its bar is clicked.
   *
   * @param point - The clicked month.
   */
  const openMonth = (point: MonthlyDistancePoint): void => {
    if (isMonth || !MONTH_KEY_PATTERN.test(point.monthKey)) return;
    setFilterMode(FILTER_MODE_MONTH);
    setSelectedMonth(point.monthKey);
    setGranularity(GRANULARITY_DAILY);
  };

  return (
    <section aria-labelledby="pac-log-heading">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-pac-line pb-3">
        <h2 id="pac-log-heading" className="text-sm font-medium text-pac-ink">
          Ride log
        </h2>
        {activities && (
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              label="Range"
              options={RANGE_OPTIONS}
              value={filterMode}
              onChange={setFilterMode}
            />
            {filterMode === FILTER_MODE_YEAR && selectedYear !== null && (
              <RangeStepper
                label="Year"
                options={rangeOptions.years.map((year) => ({ value: String(year), label: String(year) }))}
                value={String(selectedYear)}
                onChange={(year) => setSelectedYear(Number(year))}
              />
            )}
            {isMonth && selectedMonth && (
              <RangeStepper
                label="Month"
                options={rangeOptions.months.map((month) => ({
                  value: month,
                  label: formatMonthKeyLabel(month),
                }))}
                value={selectedMonth}
                onChange={setSelectedMonth}
              />
            )}
          </div>
        )}
      </div>

      {error && <p className="py-6 text-sm text-pac-muted">{error}</p>}

      {!error && !activities && (
        <div aria-hidden className="h-[124px] animate-pulse border-b border-pac-line" />
      )}

      {activities && !stats && (
        <p className="py-6 text-sm text-pac-muted">No rides in this range.</p>
      )}

      {stats && (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-6 border-b border-pac-line py-6 sm:grid-cols-4 lg:grid-cols-5">
          <Stat label="Distance" value={MILES_FORMATTER.format(stats.totalMiles)} unit="mi" />
          <Stat label="Activities" value={COUNT_FORMATTER.format(stats.activityCount)} />
          <Stat label="Longest" value={MILES_FORMATTER.format(stats.longestRide)} unit="mi" />
          <Stat
            label="Daily average"
            value={stats.averageMilesPerDay.toFixed(AVERAGE_DECIMALS)}
            unit="mi"
          />
          <Stat
            label="Span"
            className="col-span-2 sm:col-span-4 lg:col-span-1"
            value={
              <span className="block text-base font-normal leading-snug text-pac-muted">
                {formatSpanDate(stats.startDate)}
                <span className="text-pac-faint"> to </span>
                {formatSpanDate(stats.endDate)}
              </span>
            }
          />
        </dl>
      )}

      {chartData.length > 0 && (
        <div className="pt-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm text-pac-muted">{chartTitle}</h3>
            {isMonth ? (
              <SegmentedControl
                label="Chart detail"
                options={GRANULARITY_OPTIONS}
                value={granularity}
                onChange={setGranularity}
              />
            ) : (
              <span className="font-pac-mono text-xs text-pac-faint">
                Click a month to see its days
              </span>
            )}
          </div>
          <DistanceChart
            data={chartData}
            label={chartTitle}
            isPointSelectable={!isMonth}
            onPointSelect={openMonth}
          />
        </div>
      )}
    </section>
  );
}

/**
 * Format a YYYY-MM-DD day for the span stat, like "Jun 16, 2023".
 *
 * @param isoDay - Day from buildRangeStats.
 * @returns The readable date.
 */
function formatSpanDate(isoDay: string): string {
  return SPAN_DATE_FORMATTER.format(new Date(isoDay));
}
