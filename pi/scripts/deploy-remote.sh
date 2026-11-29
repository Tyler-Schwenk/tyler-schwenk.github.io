#!/usr/bin/env bash
# Deploys to fart-pi from your own machine (LAN or Tailscale): pulls main on the pi,
# backs up the database, runs pi/scripts/deploy.sh, then waits for the backend to answer
# and smoke tests the public endpoints.
#
#   pi/scripts/deploy-remote.sh                    # whatever changed since its last deploy
#   pi/scripts/deploy-remote.sh website-backend    # just these services
#
# Push to main first -- the pi deploys what's on github. Needs ssh key access to the pi.
# PI_HOST overrides where it connects (default is the tailnet name, which works at home too).
set -euo pipefail

PI_HOST="${PI_HOST:-tyler@fart-pi.taila4ff35.ts.net}"
API_URL="${API_URL:-https://api.tyler-schwenk.com}"
PI_REPO='~/tyler-schwenk.github.io'
DB_FILE="${DB_FILE:-/mnt/ssd/db/website_backend.db}"
BACKUPS_TO_KEEP=10
HEALTH_RETRIES=20
HEALTH_WAIT_S=3
SMOKE_PATHS=(health galleries recipes videos public-square/posts fly-kills kiln/status monitor dj/status dj/sets)

services="$*"

echo "== pulling main on the pi"
# pulled here first so deploy.sh itself is the latest version when it runs
ssh "$PI_HOST" "cd $PI_REPO && git pull --ff-only origin main"

if [[ -z "$services" || " $services " == *" website-backend "* ]]; then
    echo "== backing up the database"
    ssh "$PI_HOST" "set -e
        backup=${DB_FILE}.bak-\$(date +%Y%m%d-%H%M%S)
        sudo -n sqlite3 $DB_FILE \".backup \$backup\"
        echo \"backed up to \$backup\"
        ls -1t ${DB_FILE}.bak-* | tail -n +$((BACKUPS_TO_KEEP + 1)) | xargs -r sudo -n rm --"
fi

echo "== deploying ${services:-everything that changed}"
ssh "$PI_HOST" "cd $PI_REPO && pi/scripts/deploy.sh $services"

echo "== waiting for the api"
for ((i = 1; i <= HEALTH_RETRIES; i++)); do
    if curl -fs --max-time 10 "$API_URL/health" > /dev/null; then
        break
    fi
    if ((i == HEALTH_RETRIES)); then
        echo "error: $API_URL/health never answered -- check 'docker compose logs' in pi/services/website-backend on the pi" >&2
        exit 1
    fi
    sleep "$HEALTH_WAIT_S"
done

echo "== smoke test"
failed=0
for path in "${SMOKE_PATHS[@]}"; do
    code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "$API_URL/$path")"
    echo "$code /$path"
    [[ "$code" == "200" ]] || failed=1
done
if ((failed)); then
    echo "error: some endpoints didn't return 200 -- the backup is next to the database on the pi if you need to roll back" >&2
    exit 1
fi
echo "deployed and healthy."
