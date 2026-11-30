# Development workflow

Machine addresses and SSH commands live in [CLAUDE.md](../CLAUDE.md) (Infrastructure section).

## Frontend deploy

Push to main and GitHub Actions deploys the site automatically.

## Backend deploy

Push to main, then from your own machine (home or away, over Tailscale):

```bash
pi/scripts/deploy-remote.sh                    # everything that changed since its last deploy
pi/scripts/deploy-remote.sh website-backend    # just this service
```

It pulls main on the pi, backs up the database (keeps the last 10), runs `pi/scripts/deploy.sh`, waits for the API to answer and smoke tests the public endpoints. It exits non-zero if anything fails.

On the pi itself, `pi/scripts/deploy.sh [service...]` does the pull and rebuild without the backup or checks.

Full procedure and first-time setup: [pi/docs/internal/deployment.md](../pi/docs/internal/deployment.md).

## Dependencies

Monthly update routine, the weekly audit, and which major versions are on hold: [dependencies.md](dependencies.md).
