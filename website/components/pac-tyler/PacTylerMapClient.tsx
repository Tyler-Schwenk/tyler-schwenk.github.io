"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { type CoverageTier, fetchCoverage, tierColor } from "@/lib/pacTylerCoverage";
import { fetchActivityGeoJson } from "./activityData";
import ActivityStatsPanel from "./ActivityStatsPanel";
import {
  DARK_BASEMAP_TILE_URL,
  METERS_PER_MILE,
  USER_LOCATION_DOT_BORDER_COLOR,
  USER_LOCATION_DOT_COLOR,
  USER_LOCATION_DOT_OPACITY,
  USER_LOCATION_DOT_RADIUS_PX,
} from "./constants";
import { buildDisplayGeoJson } from "./geo";
import { addTierOutlines } from "./mapLayers";

/**
 * The Pac-Tyler page body: the ride map with its legend, then the stats section.
 * Leaflet touches `window`, so this only renders on the client (PacTylerMap
 * loads it with next/dynamic and no SSR).
 *
 * @returns The map and stats.
 */
export default function PacTylerMapClient() {
  const mapRef = useRef<L.Map | null>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const userLocationMarkerRef = useRef<L.CircleMarker | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tiers, setTiers] = useState<CoverageTier[]>([]);

  useEffect(() => {
    // Prevent re-initialization
    if (mapRef.current) return;
    if (!mapContainerRef.current) return;

    // Wait for next tick to ensure DOM is fully ready
    const timeoutId = setTimeout(() => {
      if (!mapContainerRef.current) return;

      try {
        // Initialize map centered on San Diego
        const map = L.map(mapContainerRef.current, {
          center: [32.7157, -117.1611], // San Diego coordinates
          zoom: 11,
          zoomControl: true,
        });

        mapRef.current = map;

        // request location non-blockingly — if denied, nothing happens
        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            (position) => {
              const { latitude, longitude } = position.coords;
              const marker = L.circleMarker([latitude, longitude], {
                radius: USER_LOCATION_DOT_RADIUS_PX,
                color: USER_LOCATION_DOT_BORDER_COLOR,
                fillColor: USER_LOCATION_DOT_COLOR,
                fillOpacity: USER_LOCATION_DOT_OPACITY,
                weight: 2,
              });
              marker.addTo(map).bindPopup("Your location");
              userLocationMarkerRef.current = marker;
            },
            () => {
              // location denied or unavailable — totally fine, just skip
            }
          );
        }

        // Use dark themed tiles for Pac-Man aesthetic
        L.tileLayer(
          DARK_BASEMAP_TILE_URL,
          {
            attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
        subdomains: "abcd",
        maxZoom: 20,
      }
    ).addTo(map);

    // the coverage panel already reports a failed request, so just log it here
    fetchCoverage()
      .then((summary) => {
        if (mapRef.current !== map) return;
        addTierOutlines(map, summary.tiers);
        setTiers(summary.tiers);
      })
      .catch((err) => console.error("Error loading tier outlines:", err));

    /**
     * Fetches and renders GeoJSON activity data.
     *
     * @returns Promise that resolves when the map layer is ready.
     */
    const loadGeoJSON = async () => {
      try {
        setLoading(true);
        const data = await fetchActivityGeoJson();

        if (!data.features || data.features.length === 0) {
          setError("No activity data available yet. Start biking!");
          setLoading(false);
          return;
        }

        // Style function for GeoJSON layer - Pac-Man gold color
        const style = {
          color: "#E3B800", // Signature Pac-Tyler gold
          weight: 2,
          opacity: 0.8,
        };

        const displayData = buildDisplayGeoJson(data);

        // Add GeoJSON layer to map
        L.geoJSON(displayData, {
          style,
          onEachFeature: (feature, layer) => {
            // Add popup with activity details
            const props = feature.properties;
            layer.bindPopup(`
              <div style="color: #1a1a1a; font-family: 'Courier New', monospace;">
                <strong style="color: #E3B800;">${props.name}</strong><br/>
                <strong>Date:</strong> ${new Date(props.date).toLocaleDateString()}<br/>
                <strong>Distance:</strong> ${(props.distance / METERS_PER_MILE).toFixed(2)} mi<br/>
                <strong>Type:</strong> ${props.type}
              </div>
            `);
          },
        }).addTo(map);

        setLoading(false);
      } catch (err) {
        console.error("Error loading GeoJSON:", err);
        setError(
          err instanceof Error ? err.message : "Failed to load activity data"
        );
        setLoading(false);
      }
    };

    loadGeoJSON();
      } catch (err) {
        console.error("Error initializing map:", err);
        setError("Failed to initialize map");
        setLoading(false);
      }
    }, 100);

    // Cleanup on unmount
    return () => {
      clearTimeout(timeoutId);
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  return (
    <div className="space-y-6">
      {/* Loading State */}
      {loading && (
        <div className="text-center py-8">
          <div className="inline-block animate-pulse text-[#E3B800] text-xl font-mono">
            Loading Pac-Tyler data...
          </div>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="bg-red-900/20 border border-red-500 text-red-200 px-4 py-3 rounded font-mono">
          <strong>Error:</strong> {error}
        </div>
      )}

      {/* Map Container */}
      <div
        ref={mapContainerRef}
        className="w-full h-[600px] rounded-lg border-4 border-[#E3B800] shadow-[0_0_20px_rgba(227,184,0,0.3)] relative z-0"
        style={{ background: "#1a1a1a" }}
      />

      {/* Legend */}
      <div className="bg-[#1a1a1a] border-2 border-[#E3B800] rounded p-4 font-mono text-sm">
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <div className="w-8 h-1 bg-[#E3B800]"></div>
            <span className="text-[#E3B800]">Completed Routes</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-[#4A90D9] border-2 border-white"></div>
            <span className="text-gray-300">Your Location</span>
          </div>
          {tiers.map((tier) => (
            <div key={tier.tier} className="flex items-center gap-2">
              <div
                className="w-8 border-t-2 border-dashed"
                style={{ borderColor: tierColor(tier.tier) }}
              ></div>
              <span style={{ color: tierColor(tier.tier) }}>
                Tier {tier.tier}: {tier.name}
              </span>
            </div>
          ))}
          <div className="text-gray-400">Click any route for details</div>
        </div>
      </div>

      <ActivityStatsPanel />
    </div>
  );
}
