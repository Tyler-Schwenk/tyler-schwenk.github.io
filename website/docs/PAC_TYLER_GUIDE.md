# Pac-Tyler Implementation Guide

## Overview
Pac-Tyler is the page for a gamified biking challenge where the goal is to bike every street in San Diego. The implementation integrates with Strava activity data served by the Pi backend.

### Status: Data Updates Paused (June 2026)
Strava restricted API access to premium members only in June 2026, breaking the free-tier token this project authenticates with. The daily `pac-tyler-updater.timer` on fart-pi has been disabled — data is frozen as of the last successful run (activities through 2026-06-30). The plan is to run `main.py` manually one more time when Tyler moves out of San Diego to capture the tail end of the challenge, then leave the page as a static archive. See `pi/services/pac-tyler-updater/README.md` for details.

## Architecture

### Frontend (This Repository)
- **Framework**: Next.js 16 with App Router
- **Language**: TypeScript for type safety
- **Styling**: Tailwind CSS with the page's own tokens (see Styling)
- **Mapping**: Leaflet.js for interactive maps
- **Data Fetching**: Client-side fetch from `https://api.tyler-schwenk.com`

### Backend (Pi)
- **Service**: `pi/services/pac-tyler-updater/` — archived Python script, run manually
- **API**: `pi/services/website-backend/` — FastAPI serving the data files
- **Data Source**: Strava API (via refresh token, no browser needed)
- **Output**: GeoJSON + activity dataset written to `/home/tyler/pac-tyler-data/` on the Pi

## Page Layout

Top to bottom, on one centered column (`max-w-6xl`):

1. **Header**: a small "San Diego, 2023 to 2026" line, the logo as the `<h1>`, a one-line pitch, and a note that rides stop at June 30, 2026 (the Strava cutoff, see Status above)
2. **Streets eaten**: the three coverage tiers side by side (stacked on phones), each with its percent, ridden/total miles and a pac-man progress bar, plus when coverage was last counted
3. **Every ride**: the map, with zoom and "show my location" buttons top right and a layer panel bottom left
4. **Ride log**: range picker, the range's totals, and a bar chart of its miles
5. **Why** and **How it works**: the Jeff and Pac-Tom story, and a short description of the pipeline with a link to the code

## Files

Everything for the page is in `app/pac-tyler/` and `components/pac-tyler/`, apart from the shared coverage fetch in `lib/pacTylerCoverage.ts` (the coverage section and the map both use it).

| File | What it does |
|------|--------------|
| `app/pac-tyler/page.tsx` | The page: header, section order, the story and the how-it-works list. Static |
| `app/pac-tyler/layout.tsx` | Title and link preview |
| `PacTylerCoverage.tsx` | "Streets eaten": a score per tier, the pac-man progress bar, and a placeholder the same size while it loads |
| `PacTylerMap.tsx` | Loads `PacTylerMapClient` with `next/dynamic` and no SSR (Leaflet needs `window`), showing a same-sized placeholder until then |
| `PacTylerMapClient.tsx` | Creates the Leaflet map, loads rides and tier outlines onto it, and renders the loading/error overlay and the layer panel |
| `mapLayers.ts` | Leaflet helpers: tier outlines, the ride layer (hover highlight, popups), the locate button, and click-to-enable scroll zoom |
| `ActivityStatsPanel.tsx` | The ride log: loads the activity dataset, range picker, stats row and chart, and opening a month from its bar |
| `DistanceChart.tsx` | Bar chart of miles per month, day or week, with tooltips. Built from HTML elements so its labels stay crisp at any width |
| `SegmentedControl.tsx`, `RangeStepper.tsx`, `Stat.tsx` | The toggle button group, the previous/dropdown/next picker, and one figure in the stats row |
| `activityData.ts` | Fetches `/pac-tyler/activities` and `/pac-tyler/geojson` |
| `geo.ts` | Haversine distance, and merging nearby route segments for display |
| `ranges.ts` | Year/month options, range filtering and range stats |
| `series.ts` | Daily, weekly and monthly distance series, and the chart's axis scale and label positions |
| `constants.ts`, `types.ts` | Named constants (map, chart, formatters) and the dataset types |

## Behavior

### Map
- Starts on downtown San Diego, then frames the outermost tier as soon as the tier outlines load
- Rides are gold lines drawn on a canvas (`preferCanvas`), which keeps panning smooth with hundreds of them. A ride thickens while hovered, and clicking it opens a popup with its name, date, distance and type. Popups are built from DOM nodes, so a ride name is always shown as text
- Tier outlines are dashed lines in their tier color. They don't take clicks, so rides underneath still open
- The layer panel turns the rides and each tier outline on and off
- The scroll wheel scrolls the page until the map is clicked, then zooms the map until the pointer leaves it, so scrolling past the map doesn't get stuck
- The browser only asks for location when the locate button is pressed. It then drops a blue dot and flies there
- The full screen button (under locate) makes the map and its layer panel fill the screen, using the browser's fullscreen. iPhone Safari only allows that for video, so there the map is pinned over the page instead (`.pac-fullscreen` in `app/globals.css`), and the button or Escape puts it back. While it's full screen the scroll wheel always zooms the map

### Ride log
- **All time** and **Year** chart miles per month. Clicking a month's bar switches to **Month** for that month
- **Month** charts miles per day, or per week with the Daily/Weekly toggle
- The year and month pickers step through the years and months that have rides, with previous/next buttons either side of a dropdown
- Stats: distance, activity count, longest activity, daily average (over the days from the range's first to last activity), and the date span
- The y axis rounds up to a friendly step (1, 2, 2.5 or 5 times a power of ten) aiming for about five gridlines. Axis labels at the ends are pinned inside the chart, and the last one moves rather than crowding the one before it

## Data Structure

### GeoJSON Format
```typescript
interface GeoJSONData {
  type: "FeatureCollection";
  features: ActivityFeature[];
}

interface ActivityFeature {
  type: "Feature";
  geometry: {
    type: "LineString";
    coordinates: [number, number][]; // [lon, lat] pairs
  };
  properties: {
    name: string;        // Activity name
    date: string;        // ISO 8601 date
    distance: number;    // Meters
    type: string;        // "Ride", "Run", etc.
    activity_id?: number; // Strava activity ID when available
  };
}
```

### Derived Activity Dataset
The updater writes a normalized dataset for frontend analytics to `/home/tyler/pac-tyler-data/pac-tyler-activities.json` on the Pi. The FastAPI backend serves it at `GET /pac-tyler/activities`.

```typescript
interface ActivityDataset {
  generated_at: string; // ISO 8601 timestamp
  activity_count: number;
  activities: ActivityDatasetEntry[];
}

interface ActivityDatasetEntry {
  activity_id: string | null;
  name?: string;
  date: string; // ISO 8601 date
  distance_m: number;
  distance_mi: number;
  type?: string;
}
```

### Statistics Calculated
- **Total Distance**: Sum of all activity distances (converted to miles)
- **Total Activities**: Count of features in GeoJSON
- **Longest Ride**: Maximum single activity distance
- **First Activity**: Earliest date in dataset
- **Last Activity**: Most recent date in dataset

### Street Coverage
Served separately at `GET /pac-tyler/coverage` (see `pi/docs/api.md`). Types live in `lib/pacTylerCoverage.ts`:

```typescript
interface CoverageTier {
  tier: number;           // 1 is the innermost; each tier includes the lower ones
  name: string;           // e.g. "Central"
  percent_ridden: number; // 0-100, two decimals
  ridden_miles: number;
  total_miles: number;
  outline: TierOutline;   // simplified GeoJSON Polygon/MultiPolygon in [lon, lat]
}

interface CoverageSummary {
  generated_at: string;
  tiers: CoverageTier[];  // sorted innermost first by fetchCoverage()
}
```

## Styling

The page has its own look, like the other sections of the site: a night map. Near black with hairline rules between sections instead of boxed cards, warm off-white text, and pac-man gold kept for the rides and progress only. The arcade identity comes from the logo, the ghost-colored tiers, and the progress bars, where a small pac-man has eaten the ridden part and dots are left for the rest.

### Tokens
Registered as Tailwind colors in `app/globals.css` (`bg-pac-bg`, `text-pac-muted`, `border-pac-line`, ...):

| Token | Value | Use |
|-------|-------|-----|
| `pac-bg` | `#0c0c0d` | Page and map background |
| `pac-raised` | `#161618` | Map overlays, popups, tooltips, controls |
| `pac-line` | `#26262a` | Hairlines and borders |
| `pac-ink` | `#ecebe6` | Main text |
| `pac-muted` | `#a19f97` | Secondary text |
| `pac-faint` | `#6e6d68` | Labels, captions, axis text |
| `pac-gold` | `#e3b800` | Rides, progress, chart bars, focus outlines |

Tier colors are the four ghosts (Inky, Pinky, Clyde, Blinky) pulled back from arcade neon, in `TIER_COLORS` in `lib/pacTylerCoverage.ts`.

### Type
`font-pac` is Inter Tight for text and `font-pac-mono` is JetBrains Mono for figures, dates and small labels. They're the same fonts the opium den uses, so the page adds no font downloads of its own. Big numbers use `tabular-nums`.

### Leaflet
Leaflet's light controls and popups are restyled for the dark page by the `.pac-map` rules at the end of `app/globals.css`, so other Leaflet maps on the site keep the defaults.

### Basemap
CARTO's Dark Matter tiles (`dark_all`), fetched with our free CARTO key (`CARTO_BASEMAP_KEY` in `components/pac-tyler/constants.ts`). Without a key CARTO serves an "API key required" watermark instead of the map. The key is free for non-commercial use up to 5M requests a month, and CARTO emails at 80%. It's in the page on purpose: CARTO's terms don't allow fetching tiles through our own server, so the browser has to send it. To restrict it to the site's domain, revoke it or make a new one, sign in at carto.com/basemaps/apikey with Tyler's email (no password). A new key only needs swapping into that constant.

## Technical Decisions

### Why Leaflet Instead of Google Maps?
- Open source and free
- Better performance with large GeoJSON datasets
- More customizable styling
- Dark theme support out of the box
- No API key required

### Why Client-Side Data Fetching?
- Data is served from the API at runtime, so refreshing it needs no website rebuild or deployment (the dataset is currently frozen — see Status above)
- Latest activity data loads automatically on each page visit
- Reduces build time (no static generation of data)

### Why Separate Map Component Files?
- Better code organization
- Isolates SSR concerns to wrapper component
- Easier to test and maintain
- Clear separation of concerns

## Development Workflow

### Running Locally
```bash
npm run dev
# Visit http://localhost:3000/pac-tyler
```

The map will:
1. Show loading state
2. Fetch latest GeoJSON from Pi API
3. Render routes and statistics
4. Allow interaction with map and popups

### Building for Production
```bash
npm run build
# Outputs to ./out directory
```

The build process:
1. Statically generates page HTML
2. Bundles client-side JavaScript
3. Optimizes images
4. Creates static export for GitHub Pages

### Updating Activity Data (Paused)
The `pac-tyler-updater` service on fart-pi previously ran every day at 3am via systemd timer. As of June 2026 this is paused (see Status note above) — Strava's API is no longer accessible with the free-tier token, so the timer has been disabled and data will only be updated with a manual run.

See `pi/services/pac-tyler-updater/README.md` for setup and first-time auth instructions.

### Error Handling
Each section loads its own data and fails on its own, so one failed request never blanks the page:

- **Coverage** fails: the section says coverage isn't available, with the reason. The map still loads, without tier outlines
- **Rides GeoJSON** fails or is empty: a message over the map says so. The basemap still works
- **Activity dataset** fails: the ride log says it couldn't load, with the reason
- While loading, each section shows a placeholder the same size as its content, so the page doesn't jump

The API only sends CORS headers for the live site, so on `localhost` every request fails and the page shows those error states. To see real data locally, point a browser with web security off (a throwaway profile) at the dev server.

## Performance Optimizations

### Image Optimization
- The logo uses the Next.js Image component with `priority`

### Code Splitting
- Leaflet and the map only load in the browser, through the dynamic import

### Data Processing
- Range stats and chart series are memoized, and only recalculated when the range changes
- Rides are drawn on a canvas rather than as hundreds of SVG paths

### Data Cleaning
- Activity `type` values are normalized (e.g., `root='Run'` becomes `Run`)
- Dates are normalized to ISO 8601 format
- Coordinates are validated and can optionally be simplified by setting a minimum distance threshold
- Activity tracks are split only when the distance between consecutive points exceeds the configured pause threshold

## Future Enhancements

### Potential Improvements
1. **Unridden Streets Layer**: draw `pac-tyler-street-status.geojson` (already written by the updater) on the map, highlighting streets not yet ridden. It's ~45 MB, so it'd need trimming or tiling first
2. **Activity Heatmap**: Show most frequently biked areas
3. **Activity Type Toggle**: Show/hide different activity types
4. **Map follows the ride log**: show only the rides in the picked year or month

### Technical Debt
- Add E2E tests for map interaction
- Implement better error boundaries
- Add retry logic for failed fetches
- Cache GeoJSON locally to reduce API calls

## Dependencies

### Production
- `next`: ^16.0.10
- `react`: ^19.0.0
- `leaflet`: Latest version for mapping
- `@types/leaflet`: TypeScript definitions

### Development
- `typescript`: Latest version
- `tailwindcss`: Latest version
- `eslint`: Code linting
- `prettier`: Code formatting

## Deployment

### Automatic Deployment
- Push to `main` branch triggers GitHub Actions
- Builds Next.js static site
- Deploys to GitHub Pages
- Live at https://tyler-schwenk.github.io/pac-tyler

### Manual Verification
1. Test locally: `npm run dev`
2. Build: `npm run build`
3. Check output: `ls out/pac-tyler.html`
4. Preview: `npm run start`
5. Commit and push

## Troubleshooting

### Map Not Loading
**Issue**: Blank screen or loading spinner forever  
**Solution**: Check browser console for errors, verify GeoJSON URL is accessible

### Ride Log Not Showing
**Issue**: Map loads but the ride log says it couldn't load  
**Solution**: Check `GET /pac-tyler/activities` responds, and that its entries match `ActivityDatasetEntry`

### Build Errors
**Issue**: "window is not defined"  
**Solution**: Ensure PacTylerMapClient is dynamically imported with `ssr: false`

### Styling Issues
**Issue**: Map or components not styled correctly  
**Solution**: Check Tailwind classes are valid, verify Leaflet CSS is imported

## Maintenance

### Regular Tasks
- Monitor Strava API for changes
- Update dependencies monthly: `npm update`
- Check for Next.js breaking changes
- Verify GeoJSON structure remains consistent
- Test on different browsers/devices

### Monitoring
- Check GitHub Actions for failed deployments
- Monitor bundle size in build output
- Verify map loads on live site
- Check the Pi API responds at `/pac-tyler/geojson`, `/activities` and `/coverage`

## Contact

For questions or issues with the Pac-Tyler implementation:
- **Developer**: Tyler Schwenk
- **Email**: tylerschwenk1@yahoo.com
- **GitHub**: [@Tyler-Schwenk](https://github.com/Tyler-Schwenk)

---
