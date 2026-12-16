#!/usr/bin/env bash
# runs on displaytop every 2 min (peer-watch.timer). checks fart-pi's backend, its cloudflare
# tunnel and its tailscale, and fixes what it can over lan ssh: restart the backend container,
# then reboot the pi if that didn't help. see pi/docs/services/peer-watch.md.
set -uo pipefail
source "$(dirname "$0")/peer-watch-lib.sh"

PEER_HOST="tyler@192.168.1.116"
PEER_TS_NAME="fart-pi"
LOCAL_HEALTH_URL="http://192.168.1.116:8000/health"
PUBLIC_HEALTH_URL="https://api.tyler-schwenk.com/health"
INTERNET_CHECK_URL="https://www.gstatic.com/generate_204"
BACKEND_CONTAINER="website-backend-api"
TUNNEL_CONTAINER="cloudflared-tunnel"
FAILS_BEFORE_FIX=3
REBOOT_COOLDOWN_S=21600
HTTP_TIMEOUT_S=15

healthy() { curl -fs --max-time "$HTTP_TIMEOUT_S" -o /dev/null "$1"; }

# step 1 restarts the container, step 2 (another FAILS_BEFORE_FIX checks later) reboots the pi
check_backend() {
  local fails
  if healthy "$LOCAL_HEALTH_URL"; then
    write_state backend-fails 0
    return 0
  fi
  fails=$(count_failure backend-fails)
  log "fart-pi's backend isn't answering $LOCAL_HEALTH_URL ($fails in a row)"
  if (( fails == FAILS_BEFORE_FIX )); then
    log "restarting $BACKEND_CONTAINER"
    peer_ssh "docker restart $BACKEND_CONTAINER" >/dev/null \
      || log "couldn't restart $BACKEND_CONTAINER: fart-pi isn't answering ssh either. if it's hung, its hardware watchdog should reboot it"
  elif (( fails >= 2 * FAILS_BEFORE_FIX )); then
    reboot_peer "backend still down after a container restart"
    write_state backend-fails 0
  fi
  return 1
}

# only when the backend's fine locally and the internet works, so the tunnel's the problem
check_tunnel() {
  local fails
  healthy "$INTERNET_CHECK_URL" || { log "no internet from displaytop, skipping the tunnel check"; return 0; }
  if healthy "$PUBLIC_HEALTH_URL"; then
    write_state tunnel-fails 0
    return 0
  fi
  fails=$(count_failure tunnel-fails)
  log "backend answers on the lan but not at $PUBLIC_HEALTH_URL ($fails in a row)"
  (( fails >= FAILS_BEFORE_FIX )) || return 0
  log "restarting $TUNNEL_CONTAINER"
  peer_ssh "docker restart $TUNNEL_CONTAINER" >/dev/null || log "couldn't restart $TUNNEL_CONTAINER: ssh to fart-pi failed"
  write_state tunnel-fails 0
}

if ! lan_up; then
  log "displaytop can't reach the router, so it can't judge fart-pi. skipping this round"
  exit 0
fi
check_backend && check_tunnel
check_peer_tailscale "$PEER_TS_NAME"
