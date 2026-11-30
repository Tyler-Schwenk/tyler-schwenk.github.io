"use client";

import { useEffect, useMemo, useState } from "react";
import { fetchActivityDataset } from "./activityData";
import {
  FILTER_MODE_ALL,
  FILTER_MODE_MONTH,
  FILTER_MODE_YEAR,
  GRANULARITY_DAILY,
  GRANULARITY_WEEKLY,
  MONTH_KEY_PATTERN,
} from "./constants";
import { MonthlyDistanceChart } from "./MonthlyDistanceChart";
import { buildRangeOptions, buildRangeStats, filterActivitiesByRange } from "./ranges";
import { buildDailyDistanceSeries, buildMonthlyDistanceSeries, buildWeeklyDistanceSeries, formatMonthKeyLabel } from "./series";
import { StatCard } from "./StatCard";
import type { ActivityDatasetEntry, FilterMode, MonthGranularity, MonthlyDistancePoint } from "./types";

/**
 * The "Activity Stats & Distance" section: range pickers, stat cards and the
 * distance chart. It loads the activity dataset itself and drills from the
 * monthly chart into a month when a point is clicked.
 *
 * @returns The stats section.
 */
export default function ActivityStatsPanel() {
  const [activityDataset, setActivityDataset] = useState<ActivityDatasetEntry[]>(
    []
  );
  const [availableYears, setAvailableYears] = useState<number[]>([]);
  const [availableMonths, setAvailableMonths] = useState<string[]>([]);
  const [filterMode, setFilterMode] = useState<FilterMode>(FILTER_MODE_ALL);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const [monthGranularity, setMonthGranularity] = useState<MonthGranularity>(
    GRANULARITY_DAILY
  );
  const [datasetError, setDatasetError] = useState<string | null>(null);

  const filteredActivities = useMemo(
    () =>
      filterActivitiesByRange(
        activityDataset,
        filterMode,
        selectedYear,
        selectedMonth
      ),
    [activityDataset, filterMode, selectedYear, selectedMonth]
  );

  const rangeStats = useMemo(
    () => buildRangeStats(filteredActivities),
    [filteredActivities]
  );

  const chartDistance = useMemo(() => {
    if (filterMode === FILTER_MODE_MONTH) {
      return monthGranularity === GRANULARITY_WEEKLY
        ? buildWeeklyDistanceSeries(filteredActivities, selectedMonth)
        : buildDailyDistanceSeries(filteredActivities, selectedMonth);
    }

    return buildMonthlyDistanceSeries(filteredActivities);
  }, [filteredActivities, filterMode, monthGranularity, selectedMonth]);

  const chartTitle = useMemo(() => {
    if (filterMode === FILTER_MODE_MONTH) {
      return monthGranularity === GRANULARITY_WEEKLY
        ? "Distance Per Week"
        : "Distance Per Day";
    }

    return "Distance Per Month";
  }, [filterMode, monthGranularity]);

  /**
   * Drill down into a month when a chart point is selected.
   *
   * @param point - Selected chart point.
   */
  const handlePointSelect = (point: MonthlyDistancePoint): void => {
    if (filterMode === FILTER_MODE_MONTH) {
      return;
    }

    if (!MONTH_KEY_PATTERN.test(point.monthKey)) {
      return;
    }

    setFilterMode(FILTER_MODE_MONTH);
    setSelectedMonth(point.monthKey);
    setMonthGranularity(GRANULARITY_DAILY);
  };

  useEffect(() => {
    /**
     * Fetch the derived activity dataset used by analytics charts.
     *
     * @returns Promise that resolves when the dataset is loaded.
     */
    const loadActivityDataset = async (): Promise<void> => {
      try {
        const activities = await fetchActivityDataset();
        setActivityDataset(activities);
        const options = buildRangeOptions(activities);
        setAvailableYears(options.years);
        setAvailableMonths(options.months);
        setSelectedYear((previous) => {
          if (previous !== null && options.years.includes(previous)) {
            return previous;
          }
          return options.years.length > 0
            ? options.years[options.years.length - 1]
            : null;
        });
        setSelectedMonth((previous) => {
          if (previous && options.months.includes(previous)) {
            return previous;
          }
          return options.months.length > 0
            ? options.months[options.months.length - 1]
            : null;
        });
      } catch (err) {
        console.error("Error loading activity dataset:", err);
        setDatasetError(
          err instanceof Error ? err.message : "Failed to load activity dataset"
        );
      }
    };

    loadActivityDataset();
  }, []);

  return (
    <details
      className="bg-[#1a1a1a] border-2 border-[#E3B800] rounded-lg p-6 shadow-[0_0_20px_rgba(227,184,0,0.2)]"
      open
    >
      <summary className="cursor-pointer font-mono text-[#E3B800] text-lg">
        Activity Stats &amp; Distance
      </summary>
      <div className="mt-6 space-y-6">
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex flex-col gap-2">
            <label className="text-xs uppercase tracking-wider text-gray-400 font-mono">
              Range
            </label>
            <select
              className="bg-black/40 border border-[#E3B800]/60 text-[#E3B800] font-mono text-sm rounded px-3 py-2"
              value={filterMode}
              onChange={(event) => {
                const nextMode = event.target.value as FilterMode;
                setFilterMode(nextMode);
                if (nextMode === FILTER_MODE_YEAR && selectedYear === null) {
                  setSelectedYear(
                    availableYears.length > 0
                      ? availableYears[availableYears.length - 1]
                      : null
                  );
                }
                if (nextMode === FILTER_MODE_MONTH && selectedMonth === null) {
                  setSelectedMonth(
                    availableMonths.length > 0
                      ? availableMonths[availableMonths.length - 1]
                      : null
                  );
                }
              }}
            >
              <option value={FILTER_MODE_ALL}>All Time</option>
              <option value={FILTER_MODE_YEAR}>Year</option>
              <option value={FILTER_MODE_MONTH}>Month</option>
            </select>
          </div>

          {filterMode === FILTER_MODE_YEAR && (
            <div className="flex flex-col gap-2">
              <label className="text-xs uppercase tracking-wider text-gray-400 font-mono">
                Year
              </label>
              <select
                className="bg-black/40 border border-[#E3B800]/60 text-[#E3B800] font-mono text-sm rounded px-3 py-2"
                value={selectedYear ?? ""}
                onChange={(event) =>
                  setSelectedYear(
                    event.target.value ? Number(event.target.value) : null
                  )
                }
              >
                {availableYears.map((year) => (
                  <option key={`year-${year}`} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </div>
          )}

          {filterMode === FILTER_MODE_MONTH && (
            <>
              <div className="flex flex-col gap-2">
                <label className="text-xs uppercase tracking-wider text-gray-400 font-mono">
                  Month
                </label>
                <select
                  className="bg-black/40 border border-[#E3B800]/60 text-[#E3B800] font-mono text-sm rounded px-3 py-2"
                  value={selectedMonth ?? ""}
                  onChange={(event) =>
                    setSelectedMonth(event.target.value || null)
                  }
                >
                  {availableMonths.map((monthKey) => (
                    <option key={`month-${monthKey}`} value={monthKey}>
                      {formatMonthKeyLabel(monthKey)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-xs uppercase tracking-wider text-gray-400 font-mono">
                  Detail
                </label>
                <select
                  className="bg-black/40 border border-[#E3B800]/60 text-[#E3B800] font-mono text-sm rounded px-3 py-2"
                  value={monthGranularity}
                  onChange={(event) =>
                    setMonthGranularity(event.target.value as MonthGranularity)
                  }
                >
                  <option value={GRANULARITY_DAILY}>Daily</option>
                  <option value={GRANULARITY_WEEKLY}>Weekly</option>
                </select>
              </div>
            </>
          )}
        </div>

        {datasetError && (
          <div className="bg-red-900/20 border border-red-500 text-red-200 px-4 py-3 rounded font-mono">
            <strong>Error:</strong> {datasetError}
          </div>
        )}

        {!datasetError && rangeStats && (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            <StatCard
              label="Total Miles"
              value={rangeStats.totalMiles.toFixed(1)}
              icon="Miles"
            />
            <StatCard
              label="Activities"
              value={rangeStats.activityCount.toString()}
              icon="Count"
            />
            <StatCard
              label="Longest Ride"
              value={`${rangeStats.longestRide.toFixed(1)} mi`}
              icon="Max"
            />
            <StatCard
              label="Avg Miles/Day"
              value={rangeStats.averageMilesPerDay.toFixed(2)}
              icon="Avg"
            />
            <StatCard
              label="Start Date"
              value={rangeStats.startDate}
              icon="Start"
              small
            />
            <StatCard
              label="End Date"
              value={rangeStats.endDate}
              icon="End"
              small
            />
          </div>
        )}

        {!datasetError && !rangeStats && (
          <div className="text-sm text-gray-400 font-mono">
            No activity data available for the selected range.
          </div>
        )}

        {!datasetError && chartDistance.length > 0 && (
          <MonthlyDistanceChart
            data={chartDistance}
            title={chartTitle}
            onPointSelect={handlePointSelect}
            isPointSelectable={filterMode !== FILTER_MODE_MONTH}
          />
        )}
      </div>
    </details>
  );
}
