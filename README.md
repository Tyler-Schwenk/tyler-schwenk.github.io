# tyler-schwenk.github.io

Code for [tyler-schwenk.com](https://tyler-schwenk.com), [opiumden.live](https://opiumden.live) and the home server behind it.

```
website/   Next.js static site, hosted on GitHub Pages
           website/den/ is opiumden.live, a second app sharing its components
mobile/    the opium den's iPhone and Android app (Expo)
pi/        FastAPI backend and Docker Compose services for fart-pi (Pi 5)
docs/      repo-wide notes: dev workflow, dependency upkeep
scripts/   one-off tools (garden timelapse)
```

## website

Static export of a Next.js 16 app. Dynamic stuff (galleries, forum, admin, etc.) comes from `https://api.tyler-schwenk.com` at runtime. Pushing to `main` builds and deploys it, and opiumden.live with it ([website/docs/DEN_SITE.md](website/docs/DEN_SITE.md)).

```bash
cd website
npm install
npm run dev      # tyler-schwenk.com
npm run dev:den  # opiumden.live
```

Checks: `npm run lint`, `npm run type-check`, `npm test`. Feature docs are in `website/docs/`.

## mobile

opiumden.live as a phone app, on the same API. It imports some of `website/`'s code, so it has to stay next to it.

```bash
cd mobile
npm install
npm run android  # or ios, on a mac
npm run check    # types, lint, tests
```

How it's put together, and building it on Windows: [mobile/docs/APP.md](mobile/docs/APP.md). Getting it into the stores: [mobile/docs/RELEASE.md](mobile/docs/RELEASE.md).

## pi

Everything that runs on fart-pi, plus a few agents for the other machines in the house. The API is exposed through a Cloudflare Tunnel; the rest is LAN or Tailscale only.

To deploy, push to `main`, then:

```bash
pi/scripts/deploy-remote.sh                  # every service that changed
pi/scripts/deploy-remote.sh website-backend  # one service
```

Backend checks, from the repo root: `ruff check pi/`, and `python -m pytest` in `pi/services/website-backend/`.

First-time Pi setup and the rest: [pi/docs/internal/deployment.md](pi/docs/internal/deployment.md). Each service has a page in `pi/docs/services/`.
