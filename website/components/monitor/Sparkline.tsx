"use client";

import { useState, type PointerEvent } from "react";
import { formatAgo, HISTORY_WINDOW_MS, type Severity } from "@/app/monitor/monitorFormat";
import { severityClass } from "./MonitorParts";
import styles from "./monitor.module.css";

/**
 * a small line chart of one number over the history window, ending at now.
 * time runs left to right on a fixed half hour, so a machine that was off
 * leaves a gap instead of squashing the line. hovering shows the value under
 * the pointer.
 */

// the svg's own units; it stretches to its box, and the line keeps a 2px stroke
const VIEW_WIDTH = 100;
const VIEW_HEIGHT = 30;
// agents report every 30 s, so a longer gap means missed reports: break the line there
const MAX_STEP_MS = 90_000;

/** one point of the line. */
export type SparkPoint = { tMs: number; value: number | null };

/**
 * the line's runs of points without gaps, in svg units.
 * @param points - oldest first.
 * @param startMs - the left edge's time.
 * @param min - the value at the bottom.
 * @param max - the value at the top.
 * @returns each run as [x, y] pairs.
 */
function lineRuns(points: SparkPoint[], startMs: number, min: number, max: number): [number, number][][] {
  const span = max - min || 1;
  const runs: [number, number][][] = [];
  let run: [number, number][] = [];
  let lastMs = -Infinity;
  for (const { tMs, value } of points) {
    if (value === null || tMs - lastMs > MAX_STEP_MS) {
      if (run.length > 0) runs.push(run);
      run = [];
    }
    lastMs = tMs;
    if (value === null) continue;
    const clamped = Math.min(max, Math.max(min, value));
    run.push([((tMs - startMs) / HISTORY_WINDOW_MS) * VIEW_WIDTH, VIEW_HEIGHT - ((clamped - min) / span) * VIEW_HEIGHT]);
  }
  if (run.length > 0) runs.push(run);
  return runs;
}

/**
 * the point nearest a time, skipping gaps.
 * @param points - oldest first.
 * @param tMs - the time.
 * @returns its index, or -1 if none has a value.
 */
function nearestIndex(points: SparkPoint[], tMs: number): number {
  let best = -1;
  for (let i = 0; i < points.length; i += 1) {
    if (points[i].value === null) continue;
    if (best === -1 || Math.abs(points[i].tMs - tMs) < Math.abs(points[best].tMs - tMs)) best = i;
  }
  return best;
}

/**
 * one number's last half hour.
 * @param props.points - samples, oldest first.
 * @param props.nowMs - the right edge, on the same clock as the samples.
 * @param props.min - the value at the bottom.
 * @param props.max - the value at the top.
 * @param props.severity - colors the line like the number it goes with.
 * @param props.format - turns a value into words for the hover.
 * @param props.label - what it shows, for screen readers.
 */
export default function Sparkline({
  points,
  nowMs,
  min,
  max,
  severity = "ok",
  format,
  label,
}: {
  points: SparkPoint[];
  nowMs: number;
  min: number;
  max: number;
  severity?: Severity;
  format: (value: number) => string;
  label: string;
}) {
  const [hover, setHover] = useState(-1);
  const startMs = nowMs - HISTORY_WINDOW_MS;
  const runs = lineRuns(points, startMs, min, max);

  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const fraction = (event.clientX - box.left) / box.width;
    setHover(nearestIndex(points, startMs + fraction * HISTORY_WINDOW_MS));
  };

  const hovered = hover >= 0 ? points[hover] : null;
  const hoverPct = hovered ? ((hovered.tMs - startMs) / HISTORY_WINDOW_MS) * 100 : 0;
  return (
    <div
      className={`${styles.spark} ${severityClass(severity)}`}
      onPointerMove={onMove}
      onPointerLeave={() => setHover(-1)}
      role="img"
      aria-label={`${label}, last 30 minutes`}
    >
      <svg viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
        {runs.map((run) => {
          const line = run.map(([x, y]) => `${x},${y}`).join(" ");
          const area = `${run[0][0]},${VIEW_HEIGHT} ${line} ${run[run.length - 1][0]},${VIEW_HEIGHT}`;
          return (
            <g key={run[0][0]}>
              <polygon className={styles.sparkArea} points={area} />
              <polyline className={styles.sparkLine} points={line} vectorEffect="non-scaling-stroke" />
            </g>
          );
        })}
      </svg>
      {hovered && hovered.value !== null && (
        <>
          <div className={styles.sparkCursor} style={{ left: `${hoverPct}%` }} />
          <div className={styles.sparkTip} style={{ left: `${Math.min(80, Math.max(20, hoverPct))}%` }}>
            {format(hovered.value)} · {formatAgo(hovered.tMs, nowMs)}
          </div>
        </>
      )}
    </div>
  );
}
