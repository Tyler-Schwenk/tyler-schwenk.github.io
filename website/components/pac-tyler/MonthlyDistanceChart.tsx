"use client";

import { useState } from "react";
import { CHART_PADDING, CHART_POINT_RADIUS, CHART_STROKE_WIDTH, CHART_VIEWBOX_HEIGHT, CHART_VIEWBOX_WIDTH, CHART_Y_TICK_COUNT } from "./constants";
import { buildChartPath, buildChartPoints, buildTickIndices } from "./series";
import { MonthlyDistancePoint } from "./types";

/**
 * Props for the distance chart.
 */
export interface MonthlyDistanceChartProps {
  data: MonthlyDistancePoint[];
  title: string;
  onPointSelect?: (point: MonthlyDistancePoint) => void;
  isPointSelectable: boolean;
}

/**
 * Distance chart for Pac-Tyler activities.
 *
 * @param props - Chart props.
 * @returns Chart component.
 */
export function MonthlyDistanceChart({
  data,
  title,
  onPointSelect,
  isPointSelectable,
}: MonthlyDistanceChartProps) {
  // must run before any early return -- hooks have to be called in the same
  // order on every render, and this component renders nothing when empty
  const [hoveredPoint, setHoveredPoint] = useState<{
    key: string;
    label: string;
    miles: number;
    x: number;
    y: number;
  } | null>(null);

  if (data.length === 0) {
    return null;
  }

  const maxMiles = Math.max(...data.map((point) => point.miles));
  const points = buildChartPoints(data, maxMiles);
  const path = buildChartPath(points);
  const tickIndices = buildTickIndices(data.length);
  const yTickStep = maxMiles / CHART_Y_TICK_COUNT;

  return (
    <div className="bg-[#1a1a1a] border-2 border-[#E3B800] rounded-lg p-4">
      <div className="font-mono text-[#E3B800] text-sm uppercase tracking-wider mb-3">
        {title}
      </div>
      <div className="relative">
        <svg
          viewBox={`0 0 ${CHART_VIEWBOX_WIDTH} ${CHART_VIEWBOX_HEIGHT}`}
          className="w-full h-64"
          role="img"
          aria-label="Monthly distance chart"
        >
          <rect
            x={0}
            y={0}
            width={CHART_VIEWBOX_WIDTH}
            height={CHART_VIEWBOX_HEIGHT}
            fill="#1a1a1a"
          />
          <line
            x1={CHART_PADDING}
            y1={CHART_PADDING}
            x2={CHART_PADDING}
            y2={CHART_VIEWBOX_HEIGHT - CHART_PADDING}
            stroke="#2f2f2f"
            strokeWidth={1}
          />
          <line
            x1={CHART_PADDING}
            y1={CHART_VIEWBOX_HEIGHT - CHART_PADDING}
            x2={CHART_VIEWBOX_WIDTH - CHART_PADDING}
            y2={CHART_VIEWBOX_HEIGHT - CHART_PADDING}
            stroke="#2f2f2f"
            strokeWidth={1}
          />
          {Array.from({ length: CHART_Y_TICK_COUNT + 1 }).map((_, index) => {
            const value = yTickStep * index;
            const yValue = maxMiles > 0 ? value / maxMiles : 0;
            const y =
              CHART_VIEWBOX_HEIGHT - CHART_PADDING -
              (CHART_VIEWBOX_HEIGHT - CHART_PADDING * 2) * yValue;
            return (
              <g key={`y-${index}`}>
                <line
                  x1={CHART_PADDING}
                  y1={y}
                  x2={CHART_VIEWBOX_WIDTH - CHART_PADDING}
                  y2={y}
                  stroke="#2a2a2a"
                  strokeWidth={1}
                />
                <text
                  x={CHART_PADDING - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="#9ca3af"
                  fontFamily="Courier New, monospace"
                  fontSize={12}
                >
                  {value.toFixed(0)}
                </text>
              </g>
            );
          })}
          <path
            d={path}
            fill="none"
            stroke="#E3B800"
            strokeWidth={CHART_STROKE_WIDTH}
          />
          {points.map((point, index) => {
            const chartPoint = {
              key: data[index].monthKey,
              label: data[index].label,
              miles: data[index].miles,
              x: point.x,
              y: point.y,
            };

            return (
              <g key={`point-${data[index].monthKey}`}>
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={CHART_POINT_RADIUS}
                  fill="#E3B800"
                />
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={CHART_POINT_RADIUS * 3}
                  fill="transparent"
                  className={isPointSelectable ? "cursor-pointer" : undefined}
                  onMouseEnter={() => setHoveredPoint(chartPoint)}
                  onMouseLeave={() => setHoveredPoint(null)}
                  onClick={() => onPointSelect?.(data[index])}
                />
              </g>
            );
          })}
          {tickIndices.map((index) => {
            const point = points[index];
            return (
              <text
                key={`x-${data[index].monthKey}`}
                x={point.x}
                y={CHART_VIEWBOX_HEIGHT - CHART_PADDING + 20}
                textAnchor="middle"
                fill="#9ca3af"
                fontFamily="Courier New, monospace"
                fontSize={12}
              >
                {data[index].label}
              </text>
            );
          })}
        </svg>
        {hoveredPoint && (
          <div
            className="absolute pointer-events-none bg-black/90 border border-[#E3B800] text-[#E3B800] px-3 py-2 rounded text-xs font-mono whitespace-nowrap"
            style={{
              left: `${(hoveredPoint.x / CHART_VIEWBOX_WIDTH) * 100}%`,
              top: `${(hoveredPoint.y / CHART_VIEWBOX_HEIGHT) * 100}%`,
              transform: "translate(-50%, -120%)",
            }}
          >
            <div>{hoveredPoint.label}</div>
            <div>{hoveredPoint.miles.toFixed(1)} mi</div>
          </div>
        )}
      </div>
    </div>
  );
}
