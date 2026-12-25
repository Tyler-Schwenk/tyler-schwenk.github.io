# Gallery Documentation

## Overview

The gallery page displays photo and video collections organized into two sections:
- **Trips** — adventure-based galleries (climbing, travel, events), with the videos mixed in
- **People** — social galleries (friends, family, college, etc.)

All media is served from the Pi backend at `https://api.tyler-schwenk.com`. Photos and videos live on the Pi's external drive. The frontend fetches gallery data at build time (static export), so changes to galleries on the Pi require a frontend redeploy to appear.

---

## Architecture

### Data Flow

```
next build
  └── GalleryPage (async server component)
        ├── GET /galleries          → all public galleries, sorted by display_order DESC
        ├── GET /galleries/slug/{slug} for each → photos list with sizes
        ├── GET /videos             → all public videos, slotted in among the trips by mergeVideos
        └── builds Album objects → passed to GalleryWall
```

### Routes

- `/gallery` — main gallery index ([app/gallery/page.tsx](../app/gallery/page.tsx))
- `/gallery#{slug}` — an open album on the index page, for trips and people
- `/gallery/[trip]` — unused
- `/gallery/people/[category]` — full-page people gallery viewer

---

## Gallery Categorization

Categorization is controlled by `PEOPLE_SLUGS` in [app/gallery/page.tsx](../app/gallery/page.tsx):

```typescript
const PEOPLE_SLUGS = new Set(["friends", "college", "palestinepals", "family", "bikenite"]);
```

Galleries whose slug is in this set render under **People**; all others render under **Trips**. To move a new gallery to the People section, add its slug here and redeploy.

### Gallery Sort Order

Galleries are sorted by `display_order` descending (higher value = shown first). New galleries created via the upload API automatically get `max(display_order) + 10`, so they appear at the front. Reorder galleries via the admin panel at `https://tyler-schwenk.com/admin`.

Videos have no manual order. `mergeVideos` ([wallItems.ts](../components/gallery/wallItems.ts)) puts each
one before the first trip uploaded earlier than it. When upload dates put a video in the wrong spot, add
its slug and its trip's slug to `TRIP_FOR_VIDEO` in page.tsx and it sits right before that trip.

### Extra Links

`GALLERY_EXTRA_LINKS` in page.tsx maps a gallery slug to a `{ url, text }` link shown under the
album's description, for more photos hosted elsewhere. Galleries with no photos are left off the page.

---

## Components

### GalleryWall ([components/gallery/GalleryWall.tsx](../components/gallery/GalleryWall.tsx))

Client component for the whole index page. Trips and People show one photo per album, picked at
random after each page load (not during render, so it can't mismatch the static HTML). Clicking one
opens the album: every photo in the same kind of grid. The open album's slug is in the url hash, so
the browser's back button closes it and albums can be linked to. Videos are one tile each with a play
icon and open straight in the viewer. Opening a viewer adds a history entry (`useViewerState.ts`), so
back closes the viewer first, then the album.

### JustifiedGrid ([components/gallery/JustifiedGrid.tsx](../components/gallery/JustifiedGrid.tsx))

Edge-to-edge rows that keep each photo's shape, with 8 px gaps (4 on phones) so the laser floor shows between them. `justifyRows.ts` does the sizing
from each photo's stored `width` / `height`; ones without a size are treated as 4:3.

### LaserBackdrop ([components/gallery/LaserBackdrop.tsx](../components/gallery/LaserBackdrop.tsx))

The starry sky and laser grid floor, fixed behind the page. The stars stay still. The floor
slides with the scroll through a css scroll timeline, so it stays in step with the photos: its nearest
edge moves exactly as fast as they do and the rest slower. Browsers without scroll timelines get a still
floor. Also draws the tape grain, the scanlines over the backdrop and titles (the photo grids sit above them, so photos
stay untouched), and the `#gallery-tape` svg filter that gives the titles
their wobble and colour bleed. `--horizon` in
`gallery.module.css` sets where the floor starts.

### Titles ([components/gallery/GalleryTitles.tsx](../components/gallery/GalleryTitles.tsx))

- `FeatureTitle`: the glowing blue 3D "GALLERY" on the wall. An svg stretched to a fixed width, so it suits one word of 6 to 9 letters.
- `ChromeTitle`: silver block letters for an open album's name. Wraps, so any length works.
- `MarqueeHeading`: the neon theatre sign over Trips and People.

### PhotoViewer, VideoViewer ([components/gallery/GalleryViewer.tsx](../components/gallery/GalleryViewer.tsx))

Fullscreen viewers. Photos: swipe, arrow keys, arrow buttons or the thumbnail strip to move, Escape
to close. The thumbnail shows until the full-res file loads over it. Grids and the strip only load
thumbnails.

A video with `has_public_cut` gets `?token=<jwt>` added to its stream url when this browser has any
live login stored (admin, kitchen, kiln or dj token), so logged-in viewers get the full video and
everyone else the edited public cut. See the Videos section of `pi/docs/api.md`.

### GalleryModal ([components/GalleryModal.tsx](../components/GalleryModal.tsx))

The card grid and modal viewer, used only for the tree photos on `/projects/others`.

### PeopleGalleryClient

Full-page people gallery viewer with thumbnail strip, nav arrows, and photo counter. Photos take a full-res `src` and a small `thumbSrc`.

---

## Media URLs

| Content | URL |
|---|---|
| Photo (full res) | `https://api.tyler-schwenk.com/galleries/photos/{id}/file` |
| Photo (thumbnail) | `https://api.tyler-schwenk.com/galleries/photos/{id}/file?thumbnail=true` |
| Video stream | `https://api.tyler-schwenk.com/videos/{id}/stream` |
| Video thumbnail | `https://api.tyler-schwenk.com/videos/{id}/thumbnail` |

---

## Adding New Galleries

### Trip Gallery (no code change needed)

1. Upload photos via `https://tyler-schwenk.com/admin`
2. Create a new gallery with a name, slug, and description
3. Push to `main` — the gallery auto-appears under Trips

### People Gallery

Same as above, plus add the slug to `PEOPLE_SLUGS` in page.tsx and redeploy.

For a `/gallery/people/{slug}` detail page, also add to `CATEGORY_CONFIG` in [app/gallery/people/[category]/page.tsx](../app/gallery/people/%5Bcategory%5D/page.tsx).

### Video

Upload via the admin panel — videos are auto-fetched, no code change needed.

---

## File Structure

```
app/gallery/
├── page.tsx                           # main gallery index (async server component)
├── [trip]/page.tsx                    # unused
└── people/[category]/
    ├── page.tsx                       # people gallery (async server component)
    └── PeopleGalleryClient.tsx        # people gallery client component

components/
└── gallery/
    ├── GalleryWall.tsx                # sections, album view, hash routing
    ├── GalleryTitles.tsx              # laser title, chrome album title, neon signs
    ├── LaserBackdrop.tsx              # stars and the laser floor
    ├── gallery.module.css             # the look of the backdrop and titles
    ├── GalleryViewer.tsx              # fullscreen photo and video viewers
    ├── JustifiedGrid.tsx              # edge-to-edge rows
    ├── justifyRows.ts                 # row sizing (tested)
    ├── useViewerState.ts              # open viewer, closed by the back button
    └── wallItems.ts                   # album type, slots videos among trips (tested)

app/admin/                             # admin page (see ADMIN.md)
```

## Static Site Generation

All API calls happen during `next build` on GitHub Actions. The Pi must be reachable during the build. If the API is down for a gallery, that gallery is left off the page (the build does not fail).

## Styling

- **Theme**: 80s and 90s movie intros off a worn vhs tape, in `gallery.module.css`: black starry sky, violet laser floor, neon and chrome titles
- **Accent**: cyan
- **Type**: Orbitron for the laser title, League Spartan for the chrome and neon ones, VT323 (vcr on-screen text) for everything else
- **Motion**: the floor follows the scroll and titles fly in; both off under `prefers-reduced-motion`
- `/gallery/people/[category]` still has the older slate and orange look
- **Responsive**: shorter rows and full-bleed photos at 640 px and under

## Admin Panel

Manage galleries, photos, and videos at `https://tyler-schwenk.com/admin`.

- **Galleries tab**: reorder with up/down arrows, edit name/description/slug/visibility, expand to see photos, delete individual photos or entire galleries, drop zone to add photos to any gallery
- **Upload tab**: upload photos to existing or new gallery, upload videos

Login persists for 30 days via JWT stored in localStorage. Full details in `ADMIN.md`.
