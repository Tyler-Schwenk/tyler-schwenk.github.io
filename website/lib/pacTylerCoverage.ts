/**
 * Street coverage data for the Pac-Tyler page: types, a shared fetch, and
 * tier colors.
 *
 * the coverage panel and the map both need this, so the fetch is shared and
 * only happens once per page load.
 */

import { API_BASE } from "@/lib/api";

const COVERAGE_URL = `${API_BASE}/pac-tyler/coverage`;

/**
 * Pac-Man ghost colors, one per tier (inky, pinky, clyde, blinky), pulled back from arcade
 * neon so they sit on the dark map without buzzing. Gold is taken by the routes.
 */
const TIER_COLORS = ["#5fd0e3", "#f2a5d3", "#f0a35e", "#e8605a"];

/** GeoJSON polygon geometry for a tier outline. */
export interface TierOutline {
  type: "Polygon" | "MultiPolygon";
  coordinates: number[][][] | number[][][][];
}

/** One tier from pac-tyler-coverage.json. Each tier includes every lower tier. */
export interface CoverageTier {
  tier: number;
  name: string;
  percent_ridden: number;
  ridden_miles: number;
  total_miles: number;
  outline: TierOutline;
}

/** Subset of pac-tyler-coverage.json the page uses. */
export interface CoverageSummary {
  generated_at: string;
  tiers: CoverageTier[];
}

let coveragePromise: Promise<CoverageSummary> | null = null;

/**
 * Fetch the street coverage summary, reusing the first request's result.
 *
 * a failed request isn't cached, so a later call tries again.
 *
 * @returns {Promise<CoverageSummary>} Coverage summary with tiers sorted innermost first.
 */
export function fetchCoverage(): Promise<CoverageSummary> {
  if (coveragePromise) {
    return coveragePromise;
  }

  coveragePromise = fetch(COVERAGE_URL)
    .then(async (response) => {
      if (!response.ok) {
        throw new Error(`coverage request failed (${response.status})`);
      }
      const summary: CoverageSummary = await response.json();
      return { ...summary, tiers: [...summary.tiers].sort((a, b) => a.tier - b.tier) };
    })
    .catch((err) => {
      coveragePromise = null;
      throw err;
    });
  return coveragePromise;
}

/**
 * Get the display color for a tier.
 *
 * @param {number} tierNumber - Tier number, 1 is the innermost.
 * @returns {string} Hex color.
 */
export function tierColor(tierNumber: number): string {
  return TIER_COLORS[(tierNumber - 1) % TIER_COLORS.length];
}
