"use client";

import dynamic from "next/dynamic";
import { MAP_FRAME_CLASS } from "./constants";

// leaflet needs window and document, which don't exist during static generation, so the
// real map (PacTylerMapClient.tsx) only loads in the browser
const MapComponent = dynamic(() => import("./PacTylerMapClient"), {
  ssr: false,
  loading: () => (
    <div className={`${MAP_FRAME_CLASS} flex items-center justify-center`}>
      <p className="animate-pulse font-pac-mono text-xs text-pac-muted">Loading map</p>
    </div>
  ),
});

/**
 * The ride map, loaded client side only, with a same-sized placeholder until it arrives.
 *
 * @returns The map.
 */
export default function PacTylerMap() {
  return <MapComponent />;
}
