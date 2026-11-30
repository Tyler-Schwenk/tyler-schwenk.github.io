# Pac-Tyler Implementation Guide

## Overview
Pac-Tyler is a modern, interactive web page showcasing a gamified biking challenge where the goal is to bike every street in San Diego. The implementation integrates with Strava activity data served by the Pi backend.

### Status: Data Updates Paused (June 2026)
Strava restricted API access to premium members only in June 2026, breaking the free-tier token this project authenticates with. The daily `pac-tyler-updater.timer` on fart-pi has been disabled — data is frozen as of the last successful run (activities through 2026-06-30). The plan is to run `main.py` manually one more time when Tyler moves out of San Diego to capture the tail end of the challenge, then leave the page as a static archive. See `pi/services/pac-tyler-updater/README.md` for details.

## Architecture

### Frontend (This Repository)
- **Framework**: Next.js 16 with App Router
- **Language**: TypeScript for type safety
- **Styling**: Tailwind CSS with retro Pac-Man theme
- **Mapping**: Leaflet.js for interactive maps
- **Data Fetching**: Client-side fetch from `https://api.tyler-schwenk.com`

### Backend (Pi)
- **Service**: `pi/services/pac-tyler-updater/` — archived Python script, run manually
- **API**: `pi/services/website-backend/` — FastAPI serving the data files
- **Data Source**: Strava API (via refresh token, no browser needed)
- **Output**: GeoJSON + activity dataset written to `/home/tyler/pac-tyler-data/` on the Pi

## Component Structure

### 1. `app/pac-tyler/page.tsx`
Main page component containing:
- Header with Pac-Tyler logo
- Retro arcade-style title bar (1UP, PAC-TYLER, HI SCORE)
- Project description
- Pac-Tom inspiration credit
- PacTylerCoverage panel (streets ridden % per tier)
- PacTylerMap component integration
- Technical details section

**Key Features**:
- Server component (statically generated)
- Optimized images with Next.js Image component
- Responsive layout with Tailwind

### 2. `components/pac-tyler/PacTylerCoverage.tsx`
"Streets Eaten" panel above the map: one row per coverage tier (Central, Coast & College, Greater San Diego) with the tier's percent ridden, ridden/total miles, and a progress bar whose unridden part is a row of pac-dots. Each tier's label and bar border use its ghost color (`tierColor()`), matching its outline on the map. If the request fails it shows a one-line "isn't available" message instead, so the rest of the page is unaffected.

The data comes from `lib/pacTylerCoverage.ts`, which fetches `GET /pac-tyler/coverage` once per page load and shares the result with the map. The numbers and tier shapes are computed on the Pi by `pi/services/pac-tyler-updater/update_coverage.py` from the hand-drawn `coverage-tiers.geojson` -- see that README for how to redraw the tiers and what counts as a street.

### 3. `components/pac-tyler/PacTylerMap.tsx`
Wrapper component that dynamically loads the map to avoid SSR issues.

**Why Dynamic Import?**
Leaflet requires browser APIs (`window`, `document`) which aren't available during Next.js static site generation. The dynamic import with `ssr: false` ensures the map only loads on the client side.

**Loading State**:
Shows a loading indicator with the same styling as the final map.

### 4. `components/pac-tyler/PacTylerMapClient.tsx` and its helpers
Client-side map implementation with full Leaflet integration. Everything for the page is in `components/pac-tyler/`:

| File | What it does |
|------|--------------|
| `PacTylerMapClient.tsx` | The map, its loading/error states and legend, then `ActivityStatsPanel` |
| `ActivityStatsPanel.tsx` | Range pickers, stat cards and the distance chart; loads the activity dataset |
| `MonthlyDistanceChart.tsx`, `StatCard.tsx` | The chart and a stat tile |
| `activityData.ts` | Fetches `/pac-tyler/activities` and `/pac-tyler/geojson` |
| `geo.ts` | Haversine distance, and merging nearby route segments for display |
| `ranges.ts` | Year/month options, range filtering and range stats |
| `series.ts` | Daily, weekly and monthly distance series, and the chart's point/path math |
| `mapLayers.ts` | Draws the coverage tier outlines |
| `constants.ts`, `types.ts` | Named constants and the dataset types |

**Responsibilities**:
- Initialize Leaflet map centered on San Diego
- Fetch GeoJSON data from `https://api.tyler-schwenk.com/pac-tyler/geojson`
- Fetch derived activity dataset from `https://api.tyler-schwenk.com/pac-tyler/activities`
- Calculate statistics from activity data
- Render GPS tracks in Pac-Man gold (#E3B800)
- Draw each coverage tier's outline as a dashed line in its ghost color (cyan, pink, orange, red by tier), with legend entries. Outlines don't take clicks, so route popups still work
- Display interactive popups with activity details
- Show retro-styled statistics dashboard
- Render a monthly distance chart

**Data Flow**:
```
1. Component mounts → useEffect triggers
2. Initialize Leaflet map with dark tiles
3. Fetch GeoJSON from Pi API
4. Fetch derived activity dataset from Pi API
5. Parse and validate data
6. Calculate statistics (distance, activities, dates)
7. Render GeoJSON layer on map
8. Build monthly distance series
9. Update state with stats and chart data
10. Display dashboard, chart, and legend
```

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

### Color Scheme
- **Primary Gold**: `#E3B800` - Pac-Man inspired signature color
- **Background**: `#1a1a1a` - Off-black for retro feel
- **Dark Theme**: CARTO's Dark Matter basemap tiles (`dark_all`), fetched with our free CARTO key (`CARTO_BASEMAP_KEY` in `components/pac-tyler/constants.ts`). Without a key CARTO serves an "API key required" watermark instead of the map. The key is free for non-commercial use up to 5M requests a month, and CARTO emails at 80%. It's in the page on purpose: CARTO's terms don't allow fetching tiles through our own server, so the browser has to send it. To restrict it to the site's domain, revoke it or make a new one, sign in at carto.com/basemaps/apikey with Tyler's email (no password). A new key only needs swapping into that constant.
- **Accents**: Gold shadows and borders for glow effect

### Retro Elements
- Monospace fonts (Courier New, font-mono)
- Text labels for stat icons
- Border glow effects with CSS box-shadow
- Arcade-style stat cards
- "1UP" and "HI SCORE" references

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

### Network Errors
If the Pi API is unreachable:
- Displays error message with details
- Maintains page layout
- Suggests user to refresh

### Empty Data
If GeoJSON is empty:
- Shows friendly message: "No activity data available yet. Start biking!"
- Map still loads and can be interacted with
- Graceful degradation

### Invalid Data
If GeoJSON structure is incorrect:
- TypeScript prevents most type errors at compile time
- Runtime validation with try/catch
- Console logs for debugging

## Performance Optimizations

### Image Optimization
- Next.js Image component with `priority` flag for logo
- Automatic WebP conversion
- Responsive sizing

### Code Splitting
- Dynamic import reduces initial bundle size
- Leaflet only loads when map is needed
- Separate client/server components

### Data Processing
- Statistics calculated once after data fetch
- Memoized in component state
- No redundant calculations on re-renders

### Data Cleaning
- Activity `type` values are normalized (e.g., `root='Run'` becomes `Run`)
- Dates are normalized to ISO 8601 format
- Coordinates are validated and can optionally be simplified by setting a minimum distance threshold
- Activity tracks are split only when the distance between consecutive points exceeds the configured pause threshold

## Future Enhancements

### Potential Improvements
1. **Unridden Streets Layer**: draw `pac-tyler-street-status.geojson` (already written by the updater) on the map, highlighting streets not yet ridden. It's ~45 MB, so it'd need trimming or tiling first
2. **Activity Heatmap**: Show most frequently biked areas
3. **Time Range Filter**: Filter activities by date range
4. **Activity Type Toggle**: Show/hide different activity types
5. **Pac-Man Animations**: Add animated Pac-Man following recent routes
6. **Milestone Markers**: Add ghost icons for specific achievements
7. **Social Sharing**: Generate shareable images of stats

### Technical Debt
- Add unit tests for statistics calculation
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

### Statistics Not Showing
**Issue**: Map loads but no stats dashboard  
**Solution**: Check GeoJSON has valid features array, verify data structure matches interfaces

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
- Test data fetching from GitHub API

## Contact

For questions or issues with the Pac-Tyler implementation:
- **Developer**: Tyler Schwenk
- **Email**: tylerschwenk1@yahoo.com
- **GitHub**: [@Tyler-Schwenk](https://github.com/Tyler-Schwenk)

---
