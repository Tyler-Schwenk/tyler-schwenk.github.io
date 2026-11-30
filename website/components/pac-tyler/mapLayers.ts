import L from "leaflet";
import { CoverageTier, tierColor } from "@/lib/pacTylerCoverage";
import { TIER_OUTLINE_DASH, TIER_OUTLINE_OPACITY, TIER_OUTLINE_WEIGHT_PX } from "./constants";

/**
 * Interactive map component displaying Pac-Tyler biking routes
 * Styled with retro Pac-Man arcade aesthetic
 *
 * @remarks
 * This component:
 * - Loads GeoJSON activity data from GitHub
 * - Renders routes on a dark-themed map
 * - Displays routes in signature gold (#E3B800) color
 * - Calculates and displays activity statistics
 */
/**
 * Draw each coverage tier's outline on the map as a dashed line in its tier color.
 *
 * outlines don't take clicks, so route popups still work underneath them.
 *
 * @param map - Leaflet map to draw on.
 * @param tiers - Coverage tiers, innermost first.
 */
export function addTierOutlines(map: L.Map, tiers: CoverageTier[]): void {
  for (const tier of tiers) {
    L.geoJSON(tier.outline as unknown as GeoJSON.GeoJsonObject, {
      interactive: false,
      style: {
        color: tierColor(tier.tier),
        weight: TIER_OUTLINE_WEIGHT_PX,
        dashArray: TIER_OUTLINE_DASH,
        opacity: TIER_OUTLINE_OPACITY,
        fill: false,
      },
    }).addTo(map);
  }
}
