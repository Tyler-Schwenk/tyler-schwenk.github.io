"use client";

import { useEffect, useState } from "react";
import {
  type CoverageSummary,
  type CoverageTier,
  fetchCoverage,
  tierColor,
} from "@/lib/pacTylerCoverage";
import { MILES_FORMATTER, SPAN_DATE_FORMATTER } from "./constants";

const PERCENT_DECIMALS = 1;
const MAX_PERCENT = 100;
const PAC_GLYPH_SIZE_PX = 12;
// pac-man's mouth opens 30 degrees either side of straight ahead
const PAC_MOUTH_HALF_ANGLE_RAD = Math.PI / 6;
// gap between pac-man's mouth and the first uneaten dot
const DOTS_LEAD_GAP_PX = 6;
const PLACEHOLDER_TIER_COUNT = 3;

/**
 * "Streets eaten": what percent of the streets in each tier have been ridden, as a row
 * of scores with a pac-man progress bar under each.
 *
 * shows a short message instead if the backend doesn't have a coverage file yet.
 *
 * @returns The coverage section.
 */
export default function PacTylerCoverage() {
  const [coverage, setCoverage] = useState<CoverageSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchCoverage()
      .then(setCoverage)
      .catch((err) => {
        console.error("Error loading street coverage:", err);
        setError(err instanceof Error ? err.message : "coverage request failed");
      });
  }, []);

  return (
    <section aria-labelledby="pac-streets-heading">
      <div className="flex items-baseline justify-between gap-4 border-b border-pac-line pb-3">
        <h2 id="pac-streets-heading" className="text-sm font-medium text-pac-ink">
          Streets eaten
        </h2>
        {coverage && (
          <span className="font-pac-mono text-xs text-pac-faint">
            counted {SPAN_DATE_FORMATTER.format(new Date(coverage.generated_at))}
          </span>
        )}
      </div>

      {error && (
        <p className="py-6 text-sm text-pac-muted">
          Street coverage isn&apos;t available right now ({error}). The map below still works.
        </p>
      )}

      {!error && (
        <div className="grid divide-y divide-pac-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {coverage
            ? coverage.tiers.map((tier) => <TierScore key={tier.tier} tier={tier} />)
            : Array.from({ length: PLACEHOLDER_TIER_COUNT }, (_, index) => (
                <TierPlaceholder key={index} />
              ))}
        </div>
      )}

      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-pac-faint">
        Each tier includes the ones inside it, and their outlines are on the map. Freeways,
        alleys and paths don&apos;t count. A street counts once I&apos;ve ridden along it.
      </p>
    </section>
  );
}

/** Spacing shared by a tier's score and its loading placeholder, so nothing jumps on load. */
const TIER_CELL_CLASS = "py-6 sm:px-6 sm:first:pl-0 sm:last:pr-0";

/**
 * One tier's name, percent, miles and progress bar.
 *
 * @param props.tier - The tier to show.
 * @returns The tier's cell.
 */
function TierScore({ tier }: { tier: CoverageTier }) {
  const percent = Math.min(tier.percent_ridden, MAX_PERCENT);
  const color = tierColor(tier.tier);

  return (
    <div className={TIER_CELL_CLASS}>
      <div className="flex items-center gap-2 text-sm">
        <span
          aria-hidden
          className="w-4 border-t-[1.5px] border-dashed"
          style={{ borderColor: color }}
        />
        <span className="text-pac-ink">{tier.name}</span>
        <span className="ml-auto font-pac-mono text-xs text-pac-faint">Tier {tier.tier}</span>
      </div>

      <p className="mt-4 text-5xl font-medium tracking-tight tabular-nums text-pac-ink sm:text-6xl">
        {tier.percent_ridden.toFixed(PERCENT_DECIMALS)}
        <span className="ml-0.5 text-3xl text-pac-faint">%</span>
      </p>
      <p className="mt-1 font-pac-mono text-xs text-pac-muted">
        {MILES_FORMATTER.format(tier.ridden_miles)} of {MILES_FORMATTER.format(tier.total_miles)} mi
      </p>

      <PacProgress percent={percent} label={`${tier.name} streets ridden`} />
    </div>
  );
}

/**
 * A tier cell's shape while coverage loads.
 *
 * @returns The placeholder cell.
 */
function TierPlaceholder() {
  return (
    <div className={TIER_CELL_CLASS} aria-hidden>
      <div className="h-5 w-28 rounded bg-pac-raised" />
      <div className="mt-4 h-14 w-36 animate-pulse rounded bg-pac-raised" />
      <div className="mt-2 h-4 w-32 rounded bg-pac-raised" />
      <div className="mt-5 h-3" />
    </div>
  );
}

/**
 * Progress as pac-man partway along a row of dots: the eaten part is a faint gold trail
 * behind him, the rest are dots still to eat.
 *
 * @param props.percent - Progress, 0 to 100.
 * @param props.label - What's being measured, for screen readers.
 * @returns The progress bar.
 */
function PacProgress({ percent, label }: { percent: number; label: string }) {
  // keep pac-man fully inside the bar at 0% and 100%
  const half = PAC_GLYPH_SIZE_PX / 2;
  const glyphLeft = `clamp(${half}px, ${percent}%, calc(100% - ${half}px))`;

  return (
    <div
      className="relative mt-5 h-3"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={MAX_PERCENT}
      aria-valuenow={percent}
      aria-label={label}
    >
      <div
        className="absolute left-0 top-1/2 h-px -translate-y-1/2 bg-pac-gold/40"
        style={{ width: glyphLeft }}
      />
      <div
        className="absolute inset-y-0 right-0"
        style={{
          left: `calc(${glyphLeft} + ${half + DOTS_LEAD_GAP_PX}px)`,
          backgroundImage:
            "radial-gradient(circle, rgb(227 184 0 / 0.55) 1.25px, transparent 1.75px)",
          backgroundSize: "9px 100%",
          backgroundRepeat: "repeat-x",
        }}
      />
      <PacGlyph
        className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
        style={{ left: glyphLeft }}
      />
    </div>
  );
}

/**
 * A small pac-man facing right.
 *
 * @param props.className - Positioning classes.
 * @param props.style - Inline position.
 * @returns The glyph.
 */
function PacGlyph({ className, style }: { className: string; style: React.CSSProperties }) {
  const r = PAC_GLYPH_SIZE_PX / 2;
  const mouthX = r + r * Math.cos(PAC_MOUTH_HALF_ANGLE_RAD);
  const mouthOffsetY = r * Math.sin(PAC_MOUTH_HALF_ANGLE_RAD);

  return (
    <svg
      aria-hidden
      width={PAC_GLYPH_SIZE_PX}
      height={PAC_GLYPH_SIZE_PX}
      viewBox={`0 0 ${PAC_GLYPH_SIZE_PX} ${PAC_GLYPH_SIZE_PX}`}
      className={className}
      style={style}
    >
      <path
        d={`M${r} ${r} L${mouthX} ${r - mouthOffsetY} A${r} ${r} 0 1 0 ${mouthX} ${r + mouthOffsetY} Z`}
        className="fill-pac-gold"
      />
    </svg>
  );
}
