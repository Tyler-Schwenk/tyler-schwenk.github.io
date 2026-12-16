#!/usr/bin/env bash
# runs on fart-pi every 2 min (peer-watch.timer). checks displaytop's kiosk and tailscale over
# lan ssh, and reboots displaytop if the kiosk is dead. see pi/docs/services/peer-watch.md.
set -uo pipefail
source "$(dirname "$0")/peer-watch-lib.sh"

PEER_HOST="tyler@192.168.1.192"
PEER_TS_NAME="displaytop"
FAILS_BEFORE_FIX=3
REBOOT_COOLDOWN_S=21600
# kiosk-run.sh kills the browsers from 00:00 to 06:00 (displaytop's clock) to save battery
KIOSK_WAKE_HOUR=6

# kiosk-run.sh relaunches chrome itself, so chrome missing for several checks in a row (or
# kiosk-run.sh gone) means the kiosk's stuck. [k] keeps pgrep from matching this check's own shell
KIOSK_CHECK="pgrep -f '[k]iosk-run.sh' >/dev/null || { echo 'kiosk-run.sh is not running'; exit 1; }
[ \"\$(date +%-H)\" -lt $KIOSK_WAKE_HOUR ] || pgrep -x chrome >/dev/null || { echo 'chrome is not running'; exit 1; }"

check_kiosk() {
  local problem fails
  if ! ping -c 2 -W 3 192.168.1.192 >/dev/null 2>&1; then
    log "displaytop isn't answering ping. it runs on battery, so nothing here can power-cycle it"
    return 0
  fi
  if problem=$(peer_ssh "$KIOSK_CHECK" 2>&1); then
    write_state kiosk-fails 0
    return 0
  fi
  fails=$(count_failure kiosk-fails)
  log "displaytop's kiosk looks dead: ${problem:-ssh failed} ($fails in a row)"
  (( fails >= FAILS_BEFORE_FIX )) || return 0
  reboot_peer "kiosk dead: $problem"
  write_state kiosk-fails 0
}

if ! lan_up; then
  log "fart-pi can't reach the router, so it can't judge displaytop. skipping this round"
  exit 0
fi
check_kiosk
check_peer_tailscale "$PEER_TS_NAME"
