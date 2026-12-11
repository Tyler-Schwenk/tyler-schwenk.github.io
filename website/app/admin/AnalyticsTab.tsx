"use client";

import { useState } from "react";
import {
  analyticsSummaryPath,
  type AnalyticsCount,
  type AnalyticsDay,
  type AnalyticsPerson,
  type AnalyticsSummary,
} from "@/app/analytics/analyticsApi";
import { useAdminData } from "./adminApi";
import { formatDate, plural } from "./format";
import { Card, Muted, Segmented } from "./ui";

/**
 * The Analytics tab: who's been visiting the site. Public numbers leave out every
 * browser that's ever been logged in (Tyler, Jude, djs) or picked a den chat name;
 * those people get their own list at the bottom. See pi/docs/services/analytics.md.
 */

type RangeValue = "1" | "7" | "30" | "90" | "365";

const RANGES: { value: RangeValue; label: string }[] = [
  { value: "1", label: "Today" },
  { value: "7", label: "7d" },
  { value: "30", label: "30d" },
  { value: "90", label: "90d" },
  { value: "365", label: "1y" },
];
const DEFAULT_RANGE: RangeValue = "30";
const CHART_HEIGHT_PX = 140;
// past this many days the bars get too thin to hover one by one, so they lose their gap
const GAPPED_BARS_MAX_DAYS = 90;
const VIEWS_PER_VISITOR_DECIMALS = 1;

/**
 * A big number with its label.
 * @param props.label - What it counts.
 * @param props.value - The number, already formatted.
 */
function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <Card className="p-4">
      <div className="text-xs uppercase tracking-wide text-slate-400">{label}</div>
      <div className="mt-1 text-3xl font-bold tabular-nums text-white">{value}</div>
    </Card>
  );
}

/**
 * A yyyy-mm-dd day as "Dec 11".
 * @param day - The date string.
 * @returns The short date.
 */
function formatDay(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, month - 1, date).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/**
 * Views per day as bars, with the hovered (or tapped) day's numbers above the chart.
 * @param props.daily - Every day in the range, oldest first.
 */
function DailyChart({ daily }: { daily: AnalyticsDay[] }) {
  const [hovered, setHovered] = useState<AnalyticsDay | null>(null);
  const maxViews = Math.max(1, ...daily.map((day) => day.views));
  const shown = hovered ?? daily[daily.length - 1];
  const gapped = daily.length <= GAPPED_BARS_MAX_DAYS;

  return (
    <Card className="p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold text-slate-200">Page views per day</h2>
        <span className="text-sm tabular-nums text-slate-300">
          {formatDay(shown.day)}: {plural(shown.views, "view")}, {plural(shown.visitors, "visitor")}
        </span>
      </div>
      <div
        className={`mt-4 flex items-end border-b border-slate-700 ${gapped ? "gap-0.5" : ""}`}
        style={{ height: CHART_HEIGHT_PX }}
        onPointerLeave={() => setHovered(null)}
        role="img"
        aria-label={`page views per day over ${plural(daily.length, "day")}`}
      >
        {daily.map((day) => (
          <div
            key={day.day}
            className="flex h-full flex-1 items-end"
            onPointerEnter={() => setHovered(day)}
            onPointerDown={() => setHovered(day)}
          >
            <div
              className={`w-full rounded-t-[4px] ${day === shown ? "bg-orange-300" : "bg-orange-500"}`}
              style={{ height: `${(day.views / maxViews) * 100}%` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-slate-500">
        <span>{formatDay(daily[0].day)}</span>
        <span>max {maxViews}</span>
        <span>{formatDay(daily[daily.length - 1].day)}</span>
      </div>
    </Card>
  );
}

/**
 * A ranked list with a bar behind each row, sized by visitors.
 * @param props.title - Heading.
 * @param props.rows - The rows, biggest first.
 * @param props.empty - What to say when there are none.
 */
function CountList({ title, rows, empty }: { title: string; rows: AnalyticsCount[]; empty: string }) {
  const maxVisitors = Math.max(1, ...rows.map((row) => row.visitors));
  return (
    <Card className="p-4">
      <div className="mb-2 flex justify-between text-xs uppercase tracking-wide text-slate-400">
        <h2 className="font-semibold text-slate-200 normal-case tracking-normal text-sm">{title}</h2>
        <span>visitors / views</span>
      </div>
      {rows.length === 0 ? (
        <p className="py-2 text-sm text-slate-500">{empty}</p>
      ) : (
        <ul className="space-y-1">
          {rows.map((row) => (
            <li key={row.key} className="relative flex items-center gap-3 rounded px-2 py-1 text-sm">
              <div
                className="absolute inset-y-0 left-0 rounded bg-slate-800"
                style={{ width: `${(row.visitors / maxVisitors) * 100}%` }}
              />
              <span className="relative min-w-0 flex-1 truncate text-slate-100">{row.key}</span>
              <span className="relative tabular-nums text-slate-300">
                {row.visitors} <span className="text-slate-500">/ {row.views}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/**
 * One known person's row.
 * @param props.person - Their name and traffic.
 */
function PersonRow({ person }: { person: AnalyticsPerson }) {
  return (
    <li className="border-t border-slate-800 py-2 first:border-t-0">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-semibold text-white">{person.name}</span>
        <span className="text-sm tabular-nums text-slate-300">
          {plural(person.views, "view")}
          {person.devices > 1 ? `, ${person.devices} devices` : ""}
        </span>
      </div>
      <div className="mt-0.5 text-sm text-slate-400">
        last on {person.last_path}, {formatDate(person.last_seen)}
      </div>
      <div className="mt-0.5 truncate text-xs text-slate-500">most: {person.top_paths.join(", ")}</div>
    </li>
  );
}

/**
 * The Analytics tab.
 */
export default function AnalyticsTab() {
  const [range, setRange] = useState<RangeValue>(DEFAULT_RANGE);
  const summary = useAdminData<AnalyticsSummary>(analyticsSummaryPath(Number(range)), "couldn't load analytics");
  const data = summary.data;

  return (
    <div className="space-y-4">
      <Segmented options={RANGES} value={range} onChange={setRange} />
      {summary.error && <p className="text-sm text-red-400">{summary.error}</p>}
      {!data ? (
        <Muted>{summary.error ? "" : "Loading analytics..."}</Muted>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <StatTile label="Visitors" value={String(data.visitors)} />
            <StatTile label="Page views" value={String(data.views)} />
            <StatTile
              label="Views / visitor"
              value={data.visitors ? (data.views / data.visitors).toFixed(VIEWS_PER_VISITOR_DECIMALS) : "-"}
            />
          </div>
          <DailyChart daily={data.daily} />
          <CountList title="Pages" rows={data.pages} empty="No visits yet." />
          <div className="grid gap-4 md:grid-cols-3">
            <CountList title="Came from" rows={data.referrers} empty="No other sites linked here yet." />
            <CountList title="Countries" rows={data.countries} empty="No countries yet." />
            <CountList title="Devices" rows={data.devices} empty="No visits yet." />
          </div>
          <Card className="p-4">
            <h2 className="text-sm font-semibold text-slate-200">People you know</h2>
            <p className="mb-2 text-xs text-slate-500">
              Logged in, or picked a den chat name. Left out of every number above.
            </p>
            {data.people.length === 0 ? (
              <p className="py-2 text-sm text-slate-500">Nobody known in this range.</p>
            ) : (
              <ul>
                {data.people.map((person) => (
                  <PersonRow key={person.name} person={person} />
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
