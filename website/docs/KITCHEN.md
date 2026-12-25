# The Kitchen Documentation

## Overview

`/kitchen` is a recipe box: a public, phone-friendly form for adding recipes (name, description, link, tags, photos — all optional), plus a browse view with search, tag filtering, and a "random recipe" picker. It also keeps the original friends-and-family cookbook PDF as a separate section.

All recipe data and photos are served from the Pi backend at `https://api.tyler-schwenk.com`. Unlike the gallery (which fetches at build time), the recipe browser fetches client-side at runtime, so new recipes show up immediately without a frontend redeploy.

Anyone can submit a recipe (rate-limited per IP, no login). Editing or deleting a recipe requires logging in as admin via the "Admin" link in the Recipe Box title bar — same JWT account used by the admin page (`website/app/admin`, see `ADMIN.md`). Editing also covers retroactive photo management: admins can add more photos to an existing recipe, remove individual photos, and choose which photo is the cover/thumbnail.

---

## Design System

The Kitchen uses the retro desktop-OS theme documented in [docs/themes/cookbook.md](themes/cookbook.md) — toasted-cream surfaces, espresso ink, glowing orange accent, sharp 3px corners, bordered "window" chrome. It's scoped via a `.kitchen-theme` wrapper class so it doesn't affect the rest of the site (which uses its own retro-8-bit look).

- **Tokens**: CSS custom properties defined in [app/globals.css](../app/globals.css) under `.kitchen-theme` (light) and `.kitchen-theme` inside `@media (prefers-color-scheme: dark)` (dark). Named `--k-*` to avoid clashing with other tokens.
- **Fonts**: Newsreader (serif, headings), DM Sans (sans, body/UI), Geist Mono (mono, not currently used on this page but registered for future use) — loaded via `next/font/google` in [app/layout.tsx](../app/layout.tsx) as `--font-kitchen-serif` / `--font-kitchen-sans` / `--font-kitchen-mono`, with `preload: false` so only pages that render them download them.
- **Components**: [components/kitchen/](../components/kitchen/) — `KitchenWindow` (title-bar + body chrome), `KitchenButton`, `KitchenFormControls` (input/textarea/label/file input), `TagChip`, `KitchenModal`. Any future work in this section should reuse these instead of inlining new styles.

`/sd-workspaces` uses the same theme and wood background, with plain cards instead of windows ([app/sd-workspaces/page.tsx](../app/sd-workspaces/page.tsx)).

To extend the theme to a new page, wrap it in a `.kitchen-theme` div and use the same components/tokens — see [app/kitchen/page.tsx](../app/kitchen/page.tsx) for the pattern.

---

## Architecture

### Data Flow

```
RecipeBrowser (client component)
  ├── GET /recipes?search=&tags=     → filtered recipe list (debounced 300ms after typing)
  ├── GET /recipes/tags              → all tags + counts, for filter chips and the tag picker
  ├── GET /recipes/random?search=&tags= → random pick within current filters
  ├── POST /recipes                  → create (multipart, public, rate-limited)
  ├── PATCH /recipes/{id}            → edit name/description/link/tags (admin only)
  ├── DELETE /recipes/{id}           → delete (admin only)
  ├── POST /recipes/{id}/photos      → add photos to an existing recipe (admin only)
  ├── DELETE /recipes/{id}/photos/{photoId}       → remove one photo (admin only)
  ├── POST /recipes/{id}/photos/{photoId}/thumbnail → set the cover photo (admin only)
  └── POST /auth/login               → admin login, JWT stored in localStorage
```

### Routes

- `/kitchen` — the only route ([app/kitchen/page.tsx](../app/kitchen/page.tsx)). Recipe detail and the add-recipe form are modals, not separate pages.
- `/cookbook` — the old url, printed as a QR code in the physical cookbooks. [app/cookbook/page.tsx](../app/cookbook/page.tsx) is a meta-refresh redirect to `/kitchen` (static export has no server redirects), marked noindex. Never delete it or the printed codes break.

---

## Components ([components/kitchen/](../components/kitchen/))

| File | Purpose |
|---|---|
| `types.ts` | `Recipe`/`Tag`/`RecipePhoto` types, `API_BASE`, `recipePhotoUrl()` |
| `website/lib/useAdminAuth.ts` | Reads/writes the admin JWT in localStorage (shared with the admin page; The Kitchen passes `kitchen-admin-token`); exposes `isAdmin`, `login`, `logout` |
| `KitchenWindow.tsx` | Title-bar + body window chrome, the default content container, with an optional mono status bar along the bottom |
| `KitchenButton.tsx` | Button variants (primary/secondary/tertiary/ghost/danger) |
| `KitchenFormControls.tsx` | `KitchenInput`, `KitchenTextarea`, `KitchenLabel`, `KitchenFileInput` (a button-styled label around a visually hidden file input) |
| `TagChip.tsx` | Tag pill — toggleable filter, removable selection, or static display, depending on props |
| `TagPicker.tsx` | Freeform + pick-from-existing tag editor (type + Enter to add, or click a suggestion) |
| `KitchenModal.tsx` | Floating modal dialog (backdrop + title bar + body + optional footer). Escape closes the topmost dialog only, so escaping the photo lightbox leaves the recipe open; page scroll is locked while it's up |
| `RecipeCard.tsx` | Grid tile — cover photo (or the name's first letter), photo count when there's more than one, name, and tags as one truncated line |
| `RecipeBrowser.tsx` | Owns all data fetching; renders search/filter/random/add controls and the grid. While a search refetches, the old results stay up dimmed instead of blanking. The status bar shows the result count and a "clear filters" link when searching or filtering |
| `RecipeDetailModal.tsx` | Full recipe view: cover photo large with the rest as thumbnails below; clicking a photo opens it fullscreen via the shared `components/PhotoLightbox.tsx` (arrows/Escape to navigate/close). Admin sees Edit/Delete, edit mode reuses `TagPicker` and adds photo management (add/remove/set cover) |
| `AddRecipeModal.tsx` | The public add-recipe form; submits multipart `FormData` |
| `AdminLoginModal.tsx` | Email/password form calling `POST /auth/login` |

---

## Tags

Freeform: typing a tag name that doesn't exist yet creates it on submit (server-side, case-insensitive matching so "Breakfast" and "breakfast" reuse one tag). Tags are never deleted, even once no recipe references them (e.g. after editing a recipe to remove its last use of a tag, or deleting that recipe) — `GET /recipes/tags` returns every tag ever created, including ones with `recipe_count: 0`. There's no "manage tags" UI to prune these; they're harmless clutter at worst.

Tag filtering in the browse view is **AND**-based: selecting multiple tag chips shows only recipes that have all of them.

---

## Cover Photo

There's no separate "is thumbnail" flag on a photo — `RecipeCard` always shows `recipe.photos[0]`, and the backend keeps `photos` sorted by `display_order`. Newly uploaded photos get the next available `display_order`, so by default the cover is the first photo ever added. In the edit view, clicking "Make cover" on a non-first photo calls `POST /recipes/{id}/photos/{photoId}/thumbnail`, which gives that photo a lower `display_order` than the rest — no reordering UI needed for the other photos.

## Media URLs

| Content | URL |
|---|---|
| Recipe photo (full res) | `https://api.tyler-schwenk.com/recipes/photos/{id}/file` |
| Recipe photo (thumbnail) | `https://api.tyler-schwenk.com/recipes/photos/{id}/file?thumbnail=true` |

Photos are decoded/normalized/thumbnailed the same way gallery photos are (see [app/image_utils.py](../../pi/services/website-backend/app/image_utils.py) on the backend) — HEIC from iPhones gets converted to JPEG, EXIF rotation gets baked into the pixels.

---

## Admin Login

Click "Admin" in the Recipe Box title bar, log in with the same email/password as the admin page. The JWT is stored in localStorage under `kitchen-admin-token` (separate key from the gallery admin panel's `adminToken` — logging into one doesn't log you into the other). Once logged in, recipe detail modals show Edit/Delete buttons; "Admin" changes to "Log Out".

Tokens expire after 30 days (`JWT_EXPIRATION_MINUTES` on the backend). On page load, `useAdminAuth` reads the stored token's `exp` claim and discards it if it's expired, so "Admin" shows again. If the backend rejects a token mid-session (401 from any admin endpoint), `RecipeDetailModal` logs out and shows a "log in again" message.

## See Also

- [pi/docs/api.md](../../pi/docs/api.md) — recipes API behavior ("Recipes")
- [docs/themes/cookbook.md](themes/cookbook.md) — design system spec
