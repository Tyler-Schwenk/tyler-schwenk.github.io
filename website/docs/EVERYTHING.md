# Everything

`/everything` is a plain list of everything I've built: the website's sections, the
services on fart-pi and displaytop, the house automations, hardware and physical builds
(solar, the console, the kiln logger, bikes), the frog work and other projects. Each entry is a title, a one-line description and, if there's something
public to point at, a link.

## Files

| File | What it does |
|---|---|
| `data/everything.ts` | `EVERYTHING_CATEGORIES`: every category and its entries |
| `app/everything/page.tsx` | Renders the list. Server component, no client JS |

## Behavior

- Each category is a native `<details>` element, open by default; clicking its heading
  collapses it.
- An entry without `href` shows its title unlinked. Private things (the admin page, dental
  records) and backend-only services are listed that way, with a description only.
- Site routes use `Link`. Plain files in `public/` (`/airbnb-report.html`) and external
  urls use `<a>`; external ones open in a new tab.

On the home page it's the everything bagel on the table between the dice and the coffee
(`bagel.png`, drawn by `scripts/generate_home_world.py`). It's also in the sitemap.

## Adding something

Add an entry to the right category in `data/everything.ts`. Don't link anything that
needs a login or gives away private details.
