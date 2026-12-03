"use client";

import { useState } from "react";
import { MILES_FORMATTER } from "./constants";
import { buildAxisScale, buildTickIndices } from "./series";
import type { MonthlyDistancePoint } from "./types";

// bars this close to either end get their tooltip and axis label pinned to that side, so
// neither hangs off the chart
const EDGE_FRACTION = 0.12;
// a short day still shows as a sliver rather than vanishing into the baseline
const MIN_BAR_HEIGHT_PX = 2;
const TOOLTIP_GAP_PX = 8;

interface DistanceChartProps {
  data: MonthlyDistancePoint[];
  label: string;
  isPointSelectable: boolean;
  onPointSelect?: (point: MonthlyDistancePoint) => void;
}

/**
 * Bar chart of miles per period (month, day or week), with gridlines on round numbers and
 * a tooltip on hover or focus. When points are selectable each bar is a button.
 *
 * @param props.data - One point per bar, oldest first.
 * @param props.label - What the chart shows, for screen readers.
 * @param props.isPointSelectable - Whether bars can be clicked.
 * @param props.onPointSelect - Called with a bar's point when it's clicked.
 * @returns The chart, or nothing for an empty series.
 */
export function DistanceChart({ data, label, isPointSelectable, onPointSelect }: DistanceChartProps) {
  const [hovered, setHovered] = useState<number | null>(null);

  if (data.length === 0) {
    return null;
  }

  const scale = buildAxisScale(Math.max(...data.map((point) => point.miles)));
  const tickIndices = buildTickIndices(data.length);
  const percentOf = (miles: number): number => (miles / scale.max) * 100;
  const hoveredPoint = hovered === null ? null : data[hovered];

  return (
    <div role="group" aria-label={label} className="select-none">
      <div className="flex">
        <div aria-hidden className="relative h-56 w-10 shrink-0 sm:h-64">
          {scale.ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-3 translate-y-1/2 font-pac-mono text-[10px] text-pac-faint"
              style={{ bottom: `${percentOf(tick)}%` }}
            >
              {tick}
            </span>
          ))}
        </div>

        <div className="relative h-56 flex-1 sm:h-64">
          {scale.ticks.map((tick) => (
            <div
              key={tick}
              aria-hidden
              className="absolute inset-x-0 border-t border-pac-line"
              style={{ bottom: `${percentOf(tick)}%` }}
            />
          ))}

          <div
            className="absolute inset-0 flex items-end gap-px sm:gap-0.5"
            onMouseLeave={() => setHovered(null)}
          >
            {data.map((point, index) => (
              <Bar
                key={point.monthKey}
                point={point}
                heightPercent={percentOf(point.miles)}
                dimmed={hovered !== null && hovered !== index}
                selectable={isPointSelectable}
                onHover={() => setHovered(index)}
                onLeave={() => setHovered(null)}
                onSelect={() => onPointSelect?.(point)}
              />
            ))}
          </div>

          {hoveredPoint && hovered !== null && (
            <ChartTooltip
              point={hoveredPoint}
              index={hovered}
              count={data.length}
              bottomPercent={percentOf(hoveredPoint.miles)}
              selectable={isPointSelectable}
            />
          )}
        </div>
      </div>

      <div aria-hidden className="relative ml-10 mt-2 h-4">
        {tickIndices.map((index) => (
          <span
            key={data[index].monthKey}
            className="absolute whitespace-nowrap font-pac-mono text-[10px] text-pac-faint"
            style={edgeAnchoredStyle(index, data.length)}
          >
            {data[index].label}
          </span>
        ))}
      </div>
    </div>
  );
}

interface BarProps {
  point: MonthlyDistancePoint;
  heightPercent: number;
  dimmed: boolean;
  selectable: boolean;
  onHover: () => void;
  onLeave: () => void;
  onSelect: () => void;
}

/**
 * One bar. A button when it can be clicked, otherwise a labelled image.
 *
 * @param props - The bar's point, height, state and handlers.
 * @returns The bar's column.
 */
function Bar({ point, heightPercent, dimmed, selectable, onHover, onLeave, onSelect }: BarProps) {
  const description = `${point.label}: ${MILES_FORMATTER.format(point.miles)} miles`;
  const fill = (
    <span
      className={`block w-full rounded-t-[2px] bg-pac-gold transition-opacity ${
        dimmed ? "opacity-30" : "opacity-80"
      }`}
      style={{ height: point.miles > 0 ? `max(${MIN_BAR_HEIGHT_PX}px, ${heightPercent}%)` : 0 }}
    />
  );
  const columnClass = "flex h-full min-w-0 flex-1 items-end";

  if (!selectable) {
    return (
      <span role="img" aria-label={description} className={columnClass} onMouseEnter={onHover}>
        {fill}
      </span>
    );
  }

  return (
    <button
      type="button"
      aria-label={`${description}. Show this month`}
      className={`${columnClass} cursor-pointer rounded-t-[2px] focus-visible:outline-2 focus-visible:outline-pac-gold`}
      onMouseEnter={onHover}
      onFocus={onHover}
      onBlur={onLeave}
      onClick={onSelect}
    >
      {fill}
    </button>
  );
}

interface ChartTooltipProps {
  point: MonthlyDistancePoint;
  index: number;
  count: number;
  bottomPercent: number;
  selectable: boolean;
}

/**
 * The hovered bar's period and miles, floating just above the bar.
 *
 * @param props - The bar's point, position among the bars, and height.
 * @returns The tooltip.
 */
function ChartTooltip({ point, index, count, bottomPercent, selectable }: ChartTooltipProps) {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute z-10 whitespace-nowrap rounded-md border border-pac-line bg-pac-raised px-2.5 py-1.5 shadow-lg shadow-black/40"
      style={{
        ...edgeAnchoredStyle(index, count),
        bottom: `calc(${bottomPercent}% + ${TOOLTIP_GAP_PX}px)`,
      }}
    >
      <div className="text-xs text-pac-muted">{point.label}</div>
      <div className="font-pac-mono text-sm text-pac-ink">
        {MILES_FORMATTER.format(point.miles)} mi
      </div>
      {selectable && <div className="mt-0.5 text-[10px] text-pac-faint">Click to open</div>}
    </div>
  );
}

/**
 * Position something over a bar's center, pinned to the left or right near the ends so
 * it stays inside the chart.
 *
 * @param index - The bar's position.
 * @param count - How many bars there are.
 * @returns Inline left and transform.
 */
function edgeAnchoredStyle(index: number, count: number): React.CSSProperties {
  const fraction = (index + 0.5) / count;
  if (fraction < EDGE_FRACTION) {
    return { left: `${(index / count) * 100}%` };
  }
  if (fraction > 1 - EDGE_FRACTION) {
    return { right: `${((count - index - 1) / count) * 100}%` };
  }
  return { left: `${fraction * 100}%`, transform: "translateX(-50%)" };
}
