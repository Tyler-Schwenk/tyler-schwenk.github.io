# Development workflow

Machine addresses and SSH commands live in [CLAUDE.md](../CLAUDE.md) (Infrastructure section).

## Frontend deploy

Push to main and GitHub Actions deploys the site automatically.

## Backend deploy

SSH to fart-pi (see CLAUDE.md for the address), then run the deploy script. It
pulls main and rebuilds or restarts only the services that changed:

```bash
pi/scripts/deploy.sh                      # everything that changed since its last deploy
pi/scripts/deploy.sh website-backend      # just this service
```

Check the result:

```bash
cd ~/tyler-schwenk.github.io/pi/services/website-backend
docker compose ps
docker compose logs -f    # Ctrl+C to stop tailing
curl http://localhost:8000/health
```

Full procedure and first-time setup: [pi/docs/internal/deployment.md](../pi/docs/internal/deployment.md).
