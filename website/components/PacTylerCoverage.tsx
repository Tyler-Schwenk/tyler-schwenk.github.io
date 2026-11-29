"use client";

import { useEffect, useState } from "react";
import {
  type CoverageSummary,
  type CoverageTier,
  fetchCoverage,
  tierColor,
} from "@/lib/pacTylerCoverage";

const PERCENT_DECIMALS = 1;
const MILES_DECIMALS = 1;
const MAX_PERCENT = 100;
const MILES_FORMATTER = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: MILES_DECIMALS,
  maximumFractionDigits: MILES_DECIMALS,
});

/**
 * "Streets Eaten" panel: what percent of the streets in each tier have been
 * ridden, one row per tier with a Pac-Man style dot bar.
 *
 * shows a short message instead if the backend doesn't have a coverage file yet.
 *
 * @returns Coverage panel.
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

  if (error) {
    return (
      <div className="text-sm text-gray-500 font-mono">
        Street coverage isn&apos;t available right now ({error}).
      </div>
    );
  }

  if (!coverage) {
    return (
      <div className="text-sm text-[#E3B800] font-mono animate-pulse">
        Counting streets...
      </div>
    );
  }

  return (
    <div className="bg-[#1a1a1a] border-2 border-[#E3B800] rounded-lg p-6 shadow-[0_0_20px_rgba(227,184,0,0.2)] font-mono">
      <div className="text-xs uppercase tracking-wider text-gray-400 mb-5">
        Streets Eaten
      </div>

      <div className="space-y-5">
        {coverage.tiers.map((tier) => (
          <TierRow key={tier.tier} tier={tier} />
        ))}
      </div>

      <p className="mt-5 text-xs text-gray-500 leading-relaxed">
        Each tier includes the ones inside it; their outlines are on the map.
        Freeways, alleys and paths don&apos;t count. A street counts once
        I&apos;ve ridden along it.
      </p>
    </div>
  );
}

/**
 * One tier's name, percent, miles and dot bar.
 *
 * @param props - The tier to show.
 * @returns Tier row.
 */
function TierRow({ tier }: { tier: CoverageTier }) {
  const percent = Math.min(tier.percent_ridden, MAX_PERCENT);
  const color = tierColor(tier.tier);

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
        <div className="text-sm" style={{ color }}>
          Tier {tier.tier}: {tier.name}
        </div>
        <div className="flex items-baseline gap-3">
          <span className="text-xs text-gray-400">
            {MILES_FORMATTER.format(tier.ridden_miles)} /{" "}
            {MILES_FORMATTER.format(tier.total_miles)} mi
          </span>
          <span className="text-2xl font-bold text-[#E3B800]">
            {tier.percent_ridden.toFixed(PERCENT_DECIMALS)}%
          </span>
        </div>
      </div>

      {/* eaten part is solid gold, the rest is a row of uneaten pac-dots */}
      <div
        className="h-3 rounded-full border overflow-hidden"
        style={{
          borderColor: color,
          backgroundImage:
            "radial-gradient(circle, rgba(227,184,0,0.6) 2px, transparent 2.5px)",
          backgroundSize: "12px 12px",
          backgroundPosition: "center",
        }}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={MAX_PERCENT}
        aria-valuenow={percent}
        aria-label={`Percent of tier ${tier.tier} streets ridden`}
      >
        <div className="h-full bg-[#E3B800]" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
