---
name: deploy-pi
description: Deploy pi/ changes to fart-pi and check they came up. Use after pushing changes under pi/services/.
argument-hint: "[service ...]"
---

Deploy to fart-pi. Arguments, if any, are service names under `pi/services/` to force: $ARGUMENTS

1. The Pi deploys whatever is on `origin/main`. Run `git status -sb`, and commit and push anything that's finished first.
2. Run the deploy script on the Pi. It pulls main and redeploys the services that changed since their last deploy, or only the named ones:
   `ssh tyler@192.168.1.116 "cd ~/tyler-schwenk.github.io && pi/scripts/deploy.sh $ARGUMENTS"`
   If the LAN address doesn't answer, use `tyler@fart-pi.taila4ff35.ts.net` (Tailscale).
3. Check each redeployed service:
   - website-backend: `curl -s https://api.tyler-schwenk.com/health` reports healthy.
   - Docker services: `docker compose ps` in `~/tyler-schwenk.github.io/pi/services/<name>` shows it running. If it isn't, read `docker compose logs --tail 50`.
   - systemd services (mallard-counter, trash-reminder): `systemctl status <unit> --no-pager`.
4. Report what was deployed, what was skipped and why (the script says), and anything unhealthy along with the relevant log lines.
