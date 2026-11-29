"use client";

import { useEffect, useState } from "react";
import { API_BASE } from "@/lib/api";

const COVERAGE_URL = `${API_BASE}/pac-tyler/coverage`;
const PERCENT_DECIMALS = 2;
const MILES_DECIMALS = 1;
const MAX_PERCENT = 100;
const MILES_FORMATTER = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: MILES_DECIMALS,
  maximumFractionDigits: MILES_DECIMALS,
});

/** Subset of pac-tyler-coverage.json the page uses. */
interface CoverageSummary {
  boundary_name: string;
  percent_ridden: number;
  ridden_miles: number;
  total_miles: number;
}

/**
 * "Streets eaten" panel: what percent of San Diego's streets have been ridden,
 * as a big number and a Pac-Man style dot bar.
 *
 * fetches GET /pac-tyler/coverage on mount. shows a short message instead if
 * the backend doesn't have a coverage file yet.
 *
 * @returns Coverage panel.
 */
export default function PacTylerCoverage() {
  const [coverage, setCoverage] = useState<CoverageSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    /**
     * Fetch the coverage summary from the backend.
     *
     * @returns Promise that resolves once state is set.
     */
    const loadCoverage = async (): Promise<void> => {
      try {
        const response = await fetch(COVERAGE_URL);
        if (!response.ok) {
          throw new Error(`coverage request failed (${response.status})`);
        }
        setCoverage(await response.json());
      } catch (err) {
        console.error("Error loading street coverage:", err);
        setError(err instanceof Error ? err.message : "coverage request failed");
      }
    };

    loadCoverage();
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

  const percent = Math.min(coverage.percent_ridden, MAX_PERCENT);

  return (
    <div className="bg-[#1a1a1a] border-2 border-[#E3B800] rounded-lg p-6 shadow-[0_0_20px_rgba(227,184,0,0.2)] font-mono">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
        <div className="text-xs uppercase tracking-wider text-gray-400">
          Streets Eaten
        </div>
        <div className="text-sm text-gray-400">
          {MILES_FORMATTER.format(coverage.ridden_miles)} of{" "}
          {MILES_FORMATTER.format(coverage.total_miles)} mi
        </div>
      </div>

      <div className="text-5xl font-bold text-[#E3B800] mb-4">
        {coverage.percent_ridden.toFixed(PERCENT_DECIMALS)}%
      </div>

      {/* eaten part is solid gold, the rest is a row of uneaten pac-dots */}
      <div
        className="h-4 rounded-full border border-[#E3B800]/60 overflow-hidden"
        style={{
          backgroundImage:
            "radial-gradient(circle, rgba(227,184,0,0.6) 2px, transparent 2.5px)",
          backgroundSize: "16px 16px",
          backgroundPosition: "center",
        }}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={MAX_PERCENT}
        aria-valuenow={percent}
        aria-label="Percent of streets ridden"
      >
        <div className="h-full bg-[#E3B800]" style={{ width: `${percent}%` }} />
      </div>

      <p className="mt-4 text-xs text-gray-500 leading-relaxed">
        Every street in the {coverage.boundary_name}, freeways, alleys and
        paths not included. A street counts once I&apos;ve ridden along it.
      </p>
    </div>
  );
}
