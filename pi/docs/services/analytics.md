# Analytics

The website counts its own visitors: no third-party tracker, no cookies, no IPs stored. Every
page sends a small beacon to the backend, and the admin page's Analytics tab
(`/admin#analytics`) sums them up.

## How a view gets counted

`website/components/analytics/PageViewTracker.tsx` sits in the root layout of both sites. On each page load
and client-side navigation it sends `POST /analytics/views` with:

| Field | What it is |
|---|---|
| `visitor_id` | A random uuid the browser makes once and keeps in localStorage (`site-visitor-id`) |
| `path` | The page. The backend drops the query string and hash (share links and reset tokens live there) and any trailing slash |
| `referrer` | `document.referrer`, on the first page of a visit only. The backend keeps just the host, and drops the site's own |
| `nickname` | The den chat name the browser picked (`den-chat-nickname`), if any |

It also sends the browser's first live login token (admin, kitchen admin, kiln editor, dj) as
a bearer token. The backend turns it into a name with `login_name` in `app/dependencies.py`:
`Tyler` for the admin, the kiln editor's username capitalized (`Jude`), a dj's name. A bad
or expired token just means no name.

The backend adds `country` from cloudflare's `CF-IPCountry` header and `is_mobile` from the
user agent, and drops user agents that look like bots. The beacon needs javascript, so most
crawlers never send one anyway.

opiumden.live's paths are sent with `/opium-den/live` in front (`/room` is `/opium-den/live/room`), where
those pages used to be, so their numbers carry on from before the move. The old addresses themselves
only forward, so they aren't counted. A browser is a new visitor on the other site, since
localStorage isn't shared.

Not tracked: `/admin` on both sites (Tyler's) and `/display` (the kiosk runs it all day). Nothing is sent
from `next dev`, so working on the site locally doesn't count.

Rows live in the `page_views` table (`app/models/analytics.py`), one per view, kept forever.

## Known people

A browser that has ever sent a login or a chat name is a known visitor, from its first view to
its last, including views from before it logged in. Known visitors are left out of every public
number and listed on their own under "People you know", grouped by name (so Tyler's phone and
laptop are one row with 2 devices). A browser's name is its newest login, else its newest chat
name.

So to keep a device out of the numbers, log in on it once (the admin page counts, since the
token is stored for the whole site) and visit any other page.

## The summary

`GET /analytics/summary?days=30&tz_offset_min=480` (admin) answers `AnalyticsSummary`
(`app/schemas/analytics.py`). `days` is 1 to 365, ending today. `tz_offset_min` is the
browser's `getTimezoneOffset()`, so days split at the admin's local midnight. The summing is
in `app/analytics.py`:

- `views`, `visitors`: public page views and distinct visitor ids in the range.
- `daily`: every day in the range, zeros included.
- `pages` (top 50), `referrers`, `countries`, `devices` (top 20 each): views and distinct
  visitors per key.
- `people`: known names with their views, devices, last page and time, and top 3 pages.

## Limits

- A visitor is a browser, so a cleared browser, a private window or a second device counts as
  someone new. Private windows that block storage get a new id every page load.
- Ad blockers that block requests to `api.tyler-schwenk.com/analytics` hide those visitors.
