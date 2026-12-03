"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { type CoverageTier, fetchCoverage, tierColor } from "@/lib/pacTylerCoverage";
import { fetchActivityGeoJson } from "./activityData";
import {
  COUNT_FORMATTER,
  DARK_BASEMAP_TILE_URL,
  MAP_CENTER,
  MAP_FIT_PADDING_PX,
  MAP_FRAME_CLASS,
  MAP_INITIAL_ZOOM,
  MAP_MAX_ZOOM,
} from "./constants";
import { buildDisplayGeoJson } from "./geo";
import {
  addFullscreenControl,
  addLocateControl,
  addRouteLayer,
  addTierOutlines,
  enableScrollZoomOnClick,
} from "./mapLayers";

const BASEMAP_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>';
const ROUTES_LAYER_KEY = "routes";

/**
 * The ride map: every ride in gold over a dark basemap, the coverage tier outlines, a
 * panel for turning each of those on and off, and a full screen button. Leaflet touches `window`, so this only
 * renders on the client (PacTylerMap loads it with next/dynamic and no SSR).
 *
 * @returns The map.
 */
export default function PacTylerMapClient() {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  // every toggleable layer, by "routes" or a tier number
  const layersRef = useRef(new Map<string | number, L.Layer>());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rideCount, setRideCount] = useState<number | null>(null);
  const [tiers, setTiers] = useState<CoverageTier[]>([]);
  const [hidden, setHidden] = useState<Set<string | number>>(new Set());

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const container = mapContainerRef.current;
    if (!wrapper || !container || mapRef.current) return;

    const map = L.map(container, {
      center: MAP_CENTER,
      zoom: MAP_INITIAL_ZOOM,
      zoomControl: false,
      scrollWheelZoom: false,
      // canvas keeps panning smooth with hundreds of rides drawn at once
      preferCanvas: true,
    });
    mapRef.current = map;
    const layers = layersRef.current;

    L.control.zoom({ position: "topright" }).addTo(map);
    addLocateControl(map);
    const removeFullscreen = addFullscreenControl(map, wrapper);
    enableScrollZoomOnClick(map);
    L.tileLayer(DARK_BASEMAP_TILE_URL, {
      attribution: BASEMAP_ATTRIBUTION,
      subdomains: "abcd",
      maxZoom: MAP_MAX_ZOOM,
    }).addTo(map);

    // the coverage section already reports a failed request, so just log it here
    fetchCoverage()
      .then((summary) => {
        if (mapRef.current !== map) return;
        const outlines = addTierOutlines(map, summary.tiers);
        outlines.forEach((layer, tier) => layers.set(tier, layer));
        setTiers(summary.tiers);
        // frame the outermost tier, which holds the whole challenge, instead of the ocean
        const outermost = outlines.get(summary.tiers.at(-1)?.tier ?? -1);
        if (outermost instanceof L.GeoJSON) {
          map.fitBounds(outermost.getBounds(), { padding: [MAP_FIT_PADDING_PX, MAP_FIT_PADDING_PX] });
        }
      })
      .catch((err) => console.error("Error loading tier outlines:", err));

    fetchActivityGeoJson()
      .then((data) => {
        if (mapRef.current !== map) return;
        if (!data.features || data.features.length === 0) {
          setError("There are no rides to show yet.");
          return;
        }
        layers.set(ROUTES_LAYER_KEY, addRouteLayer(map, buildDisplayGeoJson(data)));
        setRideCount(data.features.length);
      })
      .catch((err) => {
        console.error("Error loading ride GeoJSON:", err);
        const reason = err instanceof Error ? err.message : "the request failed";
        setError(`Couldn't load the rides (${reason}). Try refreshing the page.`);
      })
      .finally(() => setLoading(false));

    return () => {
      removeFullscreen();
      map.remove();
      mapRef.current = null;
      layers.clear();
    };
  }, []);

  /**
   * Show or hide one of the map's layers.
   *
   * @param key - "routes" or a tier number.
   */
  const toggleLayer = (key: string | number): void => {
    const map = mapRef.current;
    const layer = layersRef.current.get(key);
    if (!map || !layer) return;

    const next = new Set(hidden);
    if (next.has(key)) {
      next.delete(key);
      map.addLayer(layer);
    } else {
      next.add(key);
      map.removeLayer(layer);
    }
    setHidden(next);
  };

  return (
    // isolate keeps leaflet's own z-indexes from stacking above the site's floating nav
    <div ref={wrapperRef} className="relative isolate">
      <div ref={mapContainerRef} className={`pac-map ${MAP_FRAME_CLASS}`} />

      {(loading || error) && (
        <div className="pointer-events-none absolute inset-0 z-[1000] flex items-center justify-center p-6">
          <p
            role="status"
            className={`rounded-lg border border-pac-line bg-pac-raised/95 px-4 py-2.5 text-sm ${
              error ? "text-pac-ink" : "animate-pulse font-pac-mono text-xs text-pac-muted"
            }`}
          >
            {error ?? "Loading rides"}
          </p>
        </div>
      )}

      {(rideCount !== null || tiers.length > 0) && (
        <fieldset className="absolute bottom-3 left-3 z-[1000] rounded-lg border border-pac-line bg-pac-raised/95 px-3 py-2 text-xs">
          <legend className="sr-only">Map layers</legend>
          {rideCount !== null && (
            <LayerToggle
              label={`Rides (${COUNT_FORMATTER.format(rideCount)})`}
              on={!hidden.has(ROUTES_LAYER_KEY)}
              onToggle={() => toggleLayer(ROUTES_LAYER_KEY)}
              swatch={<span className="h-0.5 w-4 rounded-full bg-pac-gold" />}
            />
          )}
          {tiers.map((tier) => (
            <LayerToggle
              key={tier.tier}
              label={tier.name}
              on={!hidden.has(tier.tier)}
              onToggle={() => toggleLayer(tier.tier)}
              swatch={
                <span
                  className="w-4 border-t-[1.5px] border-dashed"
                  style={{ borderColor: tierColor(tier.tier) }}
                />
              }
            />
          ))}
        </fieldset>
      )}
    </div>
  );
}

interface LayerToggleProps {
  label: string;
  on: boolean;
  onToggle: () => void;
  swatch: React.ReactNode;
}

/**
 * One row of the layer panel: a checkbox shown as the layer's line style and name,
 * dimmed while the layer is hidden.
 *
 * @param props.label - The layer's name.
 * @param props.on - Whether the layer is showing.
 * @param props.onToggle - Called when the row is clicked.
 * @param props.swatch - A sample of the layer's line.
 * @returns The row.
 */
function LayerToggle({ label, on, onToggle, swatch }: LayerToggleProps) {
  return (
    <label
      className={`flex cursor-pointer items-center gap-2 rounded py-1 transition-opacity has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-pac-gold ${
        on ? "text-pac-ink" : "text-pac-faint opacity-50"
      }`}
    >
      <input type="checkbox" className="sr-only" checked={on} onChange={onToggle} />
      <span aria-hidden className="flex w-4 items-center">
        {swatch}
      </span>
      {label}
    </label>
  );
}
