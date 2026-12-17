import L from "leaflet";
import { CoverageTier, tierColor } from "@/lib/pacTylerCoverage";
import {
  ACTIVITY_TYPE_LABELS,
  METERS_PER_MILE,
  MILES_FORMATTER,
  ROUTE_COLOR,
  ROUTE_DATE_FORMATTER,
  ROUTE_HIGHLIGHT_COLOR,
  ROUTE_HIGHLIGHT_OPACITY,
  ROUTE_HIGHLIGHT_WEIGHT_PX,
  ROUTE_OPACITY,
  ROUTE_WEIGHT_PX,
  TIER_OUTLINE_DASH,
  TIER_OUTLINE_OPACITY,
  TIER_OUTLINE_WEIGHT_PX,
  USER_LOCATION_DOT_BORDER_COLOR,
  USER_LOCATION_DOT_COLOR,
  USER_LOCATION_DOT_OPACITY,
  USER_LOCATION_DOT_RADIUS_PX,
  USER_LOCATION_ZOOM,
} from "./constants";
import type { ActivityProperties, DisplayGeoJSONData } from "./types";

const ROUTE_STYLE: L.PathOptions = {
  color: ROUTE_COLOR,
  weight: ROUTE_WEIGHT_PX,
  opacity: ROUTE_OPACITY,
};

const LOCATE_LABEL = "Show my location";
const LOCATE_FAILED_LABEL = "Couldn't get your location. Check the browser's location permission.";
const LOCATE_ICON_SVG =
  '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">' +
  '<circle cx="8" cy="8" r="5"/><circle cx="8" cy="8" r="1.5" fill="currentColor"/>' +
  '<path d="M8 0.5v2.5M8 13v2.5M0.5 8h2.5M13 8h2.5"/></svg>';

// marks the map's wrapper while it fills the screen, by either route. styled in globals.css
const FULLSCREEN_CLASS = "pac-fullscreen";
const ENTER_FULLSCREEN_LABEL = "Full screen";
const EXIT_FULLSCREEN_LABEL = "Exit full screen";
const ENTER_FULLSCREEN_ICON_SVG =
  '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">' +
  '<path d="M1 5V1h4M9 1h4v4M13 9v4H9M5 13H1V9"/></svg>';
const EXIT_FULLSCREEN_ICON_SVG =
  '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">' +
  '<path d="M5 1v4H1M13 5H9V1M9 13V9h4M1 9h4v4"/></svg>';

/**
 * Draw each coverage tier's outline on the map as a dashed line in its tier color.
 *
 * outlines don't take clicks, so route popups still work underneath them.
 *
 * @param map - Leaflet map to draw on.
 * @param tiers - Coverage tiers, innermost first.
 * @returns Each tier's layer by tier number, for toggling it later.
 */
export function addTierOutlines(map: L.Map, tiers: CoverageTier[]): Map<number, L.Layer> {
  const layers = new Map<number, L.Layer>();
  for (const tier of tiers) {
    const layer = L.geoJSON(tier.outline as unknown as GeoJSON.GeoJsonObject, {
      interactive: false,
      style: {
        color: tierColor(tier.tier),
        weight: TIER_OUTLINE_WEIGHT_PX,
        dashArray: TIER_OUTLINE_DASH,
        opacity: TIER_OUTLINE_OPACITY,
        fill: false,
      },
    }).addTo(map);
    layers.set(tier.tier, layer);
  }
  return layers;
}

/**
 * Draw every ride in gold. A ride turns thick blue while hovered, and stays that way
 * while its popup (name, date, distance, type) is open after a click, so taps on a
 * phone highlight it too.
 *
 * @param map - Leaflet map to draw on.
 * @param data - Rides, already merged for display.
 * @returns The rides layer, for toggling it later.
 */
export function addRouteLayer(map: L.Map, data: DisplayGeoJSONData): L.GeoJSON {
  const routes: L.GeoJSON = L.geoJSON(data as unknown as GeoJSON.GeoJsonObject, {
    style: ROUTE_STYLE,
    onEachFeature: (feature, layer) => {
      const path = layer as L.Path;
      const highlight = () => {
        path.setStyle({
          color: ROUTE_HIGHLIGHT_COLOR,
          weight: ROUTE_HIGHLIGHT_WEIGHT_PX,
          opacity: ROUTE_HIGHLIGHT_OPACITY,
        });
        path.bringToFront();
      };
      layer.bindPopup(buildRoutePopup(feature.properties as ActivityProperties));
      layer.on("mouseover", highlight);
      layer.on("popupopen", highlight);
      layer.on("mouseout", () => {
        if (!path.isPopupOpen()) routes.resetStyle(layer);
      });
      layer.on("popupclose", () => routes.resetStyle(layer));
    },
  });
  return routes.addTo(map);
}

/**
 * Build a ride's popup out of DOM nodes, so a ride name is always shown as text.
 *
 * @param props - The ride's properties.
 * @returns The popup's content.
 */
function buildRoutePopup(props: ActivityProperties): HTMLElement {
  const container = document.createElement("div");

  const title = document.createElement("div");
  title.className = "text-sm font-medium text-pac-ink";
  title.textContent = props.name;

  const details = document.createElement("div");
  details.className = "mt-1 font-pac-mono text-xs text-pac-muted";
  const miles = MILES_FORMATTER.format(props.distance / METERS_PER_MILE);
  const type = ACTIVITY_TYPE_LABELS[props.type] ?? props.type;
  details.textContent = `${ROUTE_DATE_FORMATTER.format(new Date(props.date))} · ${miles} mi · ${type}`;

  container.append(title, details);
  return container;
}

/**
 * Add a button under the zoom buttons that drops a dot at the visitor's location and
 * flies there. The browser only asks for location when it's pressed.
 *
 * @param map - Leaflet map to add the button to.
 */
export function addLocateControl(map: L.Map): void {
  let marker: L.CircleMarker | null = null;
  const control = new L.Control({ position: "topright" });

  control.onAdd = () => {
    const bar = L.DomUtil.create("div", "leaflet-bar");
    const button = L.DomUtil.create("button", "", bar);
    button.type = "button";
    button.title = LOCATE_LABEL;
    button.setAttribute("aria-label", LOCATE_LABEL);
    button.innerHTML = LOCATE_ICON_SVG;
    L.DomEvent.disableClickPropagation(bar);

    button.addEventListener("click", () => {
      if (!navigator.geolocation) {
        button.title = LOCATE_FAILED_LABEL;
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const here = L.latLng(position.coords.latitude, position.coords.longitude);
          marker = marker ?? createLocationMarker().addTo(map);
          marker.setLatLng(here);
          button.setAttribute("aria-pressed", "true");
          map.flyTo(here, Math.max(map.getZoom(), USER_LOCATION_ZOOM));
        },
        () => {
          button.title = LOCATE_FAILED_LABEL;
          button.setAttribute("aria-label", LOCATE_FAILED_LABEL);
        }
      );
    });
    return bar;
  };

  control.addTo(map);
}

/**
 * The blue dot for the visitor's location.
 *
 * @returns An unplaced marker.
 */
function createLocationMarker(): L.CircleMarker {
  return L.circleMarker([0, 0], {
    radius: USER_LOCATION_DOT_RADIUS_PX,
    color: USER_LOCATION_DOT_BORDER_COLOR,
    fillColor: USER_LOCATION_DOT_COLOR,
    fillOpacity: USER_LOCATION_DOT_OPACITY,
    weight: 2,
    interactive: false,
  });
}

/**
 * Add a button under the locate button that makes the map, and its overlays, fill the
 * screen. Uses the browser's fullscreen where it can; iphone safari only allows that for
 * video, so there the wrapper is pinned over the page instead, and escape or the button
 * puts it back. The scroll wheel zooms the map the whole time it's full screen.
 *
 * @param map - Leaflet map to add the button to.
 * @param wrapper - The element to fill the screen with: the map plus its layer panel.
 * @returns Cleanup that leaves full screen and removes the document listeners.
 */
export function addFullscreenControl(map: L.Map, wrapper: HTMLElement): () => void {
  const control = new L.Control({ position: "topright" });
  const bar = L.DomUtil.create("div", "leaflet-bar");
  const button = L.DomUtil.create("button", "", bar);
  button.type = "button";
  L.DomEvent.disableClickPropagation(bar);
  control.onAdd = () => bar;
  control.addTo(map);

  const usesBrowserFullscreen = document.fullscreenEnabled;

  /**
   * Match the class, button, scroll zoom and page scroll to whether the map is full screen.
   *
   * @param on - Whether the map now fills the screen.
   */
  const apply = (on: boolean): void => {
    wrapper.classList.toggle(FULLSCREEN_CLASS, on);
    const label = on ? EXIT_FULLSCREEN_LABEL : ENTER_FULLSCREEN_LABEL;
    button.title = label;
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-pressed", String(on));
    button.innerHTML = on ? EXIT_FULLSCREEN_ICON_SVG : ENTER_FULLSCREEN_ICON_SVG;
    if (on) {
      map.scrollWheelZoom.enable();
    } else {
      map.scrollWheelZoom.disable();
    }
    // the pinned fallback leaves the page underneath, which mustn't scroll behind it
    if (!usesBrowserFullscreen) {
      document.documentElement.style.overflow = on ? "hidden" : "";
    }
    map.invalidateSize();
  };

  const isOn = (): boolean => wrapper.classList.contains(FULLSCREEN_CLASS);
  const onFullscreenChange = (): void => apply(document.fullscreenElement === wrapper);
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === "Escape" && isOn()) apply(false);
  };

  button.addEventListener("click", () => {
    if (!usesBrowserFullscreen) {
      apply(!isOn());
      return;
    }
    const request = isOn() ? document.exitFullscreen() : wrapper.requestFullscreen();
    request.catch((err) => console.error("Couldn't toggle full screen for the map:", err));
  });

  if (usesBrowserFullscreen) {
    document.addEventListener("fullscreenchange", onFullscreenChange);
  } else {
    document.addEventListener("keydown", onKeyDown);
  }
  apply(false);

  return () => {
    document.removeEventListener("fullscreenchange", onFullscreenChange);
    document.removeEventListener("keydown", onKeyDown);
    if (document.fullscreenElement === wrapper) {
      document.exitFullscreen().catch(() => undefined);
    }
    wrapper.classList.remove(FULLSCREEN_CLASS);
    document.documentElement.style.overflow = "";
  };
}

/**
 * Keep the scroll wheel scrolling the page until the map is clicked, then let it zoom
 * the map until the pointer leaves. otherwise scrolling down the page gets stuck zooming.
 *
 * @param map - Leaflet map, created with scrollWheelZoom off.
 */
export function enableScrollZoomOnClick(map: L.Map): void {
  map.on("click", () => map.scrollWheelZoom.enable());
  map.on("mouseout", () => {
    // full screen there's no page to scroll, so the wheel always zooms
    if (map.getContainer().closest(`.${FULLSCREEN_CLASS}`)) return;
    map.scrollWheelZoom.disable();
  });
}
