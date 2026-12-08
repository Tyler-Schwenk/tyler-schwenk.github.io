---
name: deploy-pi
description: Deploy pi/ changes to fart-pi and check they came up. Use after pushing changes under pi/services/.
argument-hint: "[service ...]"
---

Deploy to fart-pi. Arguments, if any, are service names under `pi/services/` to force: $ARGUMENTS

1. The Pi deploys whatever is on `origin/main`. Run `git status -sb`, and commit and push anything that's finished first.
2. From the repo root, run `pi/scripts/deploy-remote.sh $ARGUMENTS`. It pulls main on the Pi, backs up the database, redeploys the changed (or named) services, waits for the API and smoke tests the public endpoints. It connects over Tailscale, which also works at home.
3. If it fails, find out why on the Pi (`ssh tyler@fart-pi.taila4ff35.ts.net`): `docker compose logs --tail 50` in `~/tyler-schwenk.github.io/pi/services/<name>` for Docker services, `systemctl status <unit> --no-pager` for systemd ones (mallard-counter, trash-reminder). The database backup sits next to the database if a rollback is needed.
4. Report what was deployed and skipped (the scripts say), and anything that failed, with the relevant log lines.
