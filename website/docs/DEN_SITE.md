# opiumden.live

The live section (everything DJ, `OPIUM_DEN.md`) is its own site at `https://opiumden.live`. The
den's front page and the music library stay on tyler-schwenk.com under `/opium-den`.

## The app

`website/den/` is a second Next app next to the main one, sharing its `node_modules`,
`components/`, `lib/` and `app/**/*Api.ts` through the same `@/` alias. It has only what's its own:

| File | Purpose |
|---|---|
| `den/app/` | The routes, the root layout (fonts, metadata, player, menu, hi-fi look), sitemap and robots |
| `den/app/den.css` | The main `globals.css`, plus telling Tailwind to look for classes in the shared folders |
| `den/denMetadata.ts` | `denPageMetadata()`, `pageMetadata()` with the den's name and preview card |
| `den/public/` | `CNAME`, favicon and preview card (`images/og/den.jpg`) |
| `den/copyShared.mjs` | Copies the dancers from `website/public` before a build or dev (gitignored) |

An image a shared component uses has to be in `den/public` too: add it to `copyShared.mjs`.

From `website/`: `npm run dev:den` and `npm run build:den` (to `den/out`). Lint, type-check and
tests cover both apps.

`DEN_SITE_URL` in `lib/siteMetadata.ts` is its address for the main site's links. The paths in
`djApi.ts` (`LIVE_ROOM_PATH` and so on) are paths on opiumden.live, so on the main site put
`DEN_SITE_URL` in front of them.

## The menu

`DenMenu`, the hamburger top right on every page: Home, Live (the live room), Artists (`/artists`),
Archive (a section of the front page, `ARCHIVE_PATH`) and About (`/about`). It's a
native popover, so Esc or a tap outside shuts it. The only link back to
tyler-schwenk.com is the "Maintained by" line at the bottom of `/about`.

`/about` is the logo (`DenLogo`, the front page's poppy until there's a real one), what
the station is, and links to the house rules and privacy notes.

## House rules, privacy and the app's reset page

- `/rules` and `/privacy` (`PolicyPage`): their text is in `components/opium-den/denPolicies.ts`, which the
  phone app draws too, so there's one copy to keep true. The app stores need the privacy page's address.
- `/delete-account`: how to delete an app account and what's kept, from the same file. Only the Play Store's listing links to it, which
  Google asks for. If what deleting does or how long backups keep things changes, change it here too.
- `/reset` (`MemberPasswordReset`): where an app account's password reset email lands. With the app installed
  the link can open there instead. `noindex`, not in the sitemap. DJs from the site reset theirs at the
  booth (`OPIUM_DEN.md`).

## Old addresses

`/opium-den/live/*`, `/opium-den/set` and `/guest-dj` on tyler-schwenk.com forward to the same page
on opiumden.live, query and hash kept (`app/opium-den/live/[[...page]]/page.tsx`, `MovedPage`).
It's a static export, so it's done in the browser, with a canonical url pointing search engines at
the new page.

Browsers keep storage per site, so logins, the chat name and the look picked on one site aren't on the
other: the DJ admin on opiumden.live needs its own login.

## Hosting

GitHub Pages, from the repo `Tyler-Schwenk/opiumden.live`, since a repo only gets one Pages site.
Nothing's edited there: the `deploy-den` job in `.github/workflows/deploy.yml` builds the den and
force pushes it on every push to main, with the deploy key in this repo's `DEN_DEPLOY_KEY` secret
(its public half is a write deploy key on the other repo).

DNS is at Porkbun: an `ALIAS` on `opiumden.live` and a `CNAME` on `www`, both to
`tyler-schwenk.github.io`. No wildcard record: with one, anybody could serve a subdomain from their own
Pages site.

The backend allows the site through CORS and links to it in emails from `DEN_SITE_URL` in its
`config.py`.
