# tyler-schwenk.github.io

Code for [tyler-schwenk.com](https://tyler-schwenk.com) and the home server behind it.

```
website/   Next.js static site, hosted on GitHub Pages
pi/        FastAPI backend and Docker Compose services for fart-pi (Pi 5)
docs/      repo-wide notes: dev workflow, dependency upkeep
scripts/   one-off tools (garden timelapse)
input/     gitignored source media, one folder per feature
```

## website

Static export of a Next.js 16 app. Dynamic stuff (galleries, forum, admin, etc.) comes from `https://api.tyler-schwenk.com` at runtime. Pushing to `main` builds and deploys it.

```bash
cd website
npm install
npm run dev
```

Checks: `npm run lint`, `npm run type-check`, `npm test`. Feature docs are in `website/docs/`.

## pi

Everything that runs on fart-pi, plus a few agents for the other machines in the house. The API is exposed through a Cloudflare Tunnel; the rest is LAN or Tailscale only.

To deploy, push to `main`, then:

```bash
pi/scripts/deploy-remote.sh                  # every service that changed
pi/scripts/deploy-remote.sh website-backend  # one service
```

Backend checks, from the repo root: `ruff check pi/`, and `python -m pytest` in `pi/services/website-backend/`.

First-time Pi setup and the rest: [pi/docs/internal/deployment.md](pi/docs/internal/deployment.md). Each service has a page in `pi/docs/services/`.
