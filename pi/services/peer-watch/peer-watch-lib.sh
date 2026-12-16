# shared bits for the watch scripts: failure counters and cooldowns kept as small files in
# $STATE_DIRECTORY (systemd's StateDirectory=, /var/lib/peer-watch), so they survive between runs.

SSH_OPTS=(-o BatchMode=yes -o ConnectTimeout=10)

log() { echo "$*"; }

read_state() { cat "$STATE_DIRECTORY/$1" 2>/dev/null || echo 0; }
write_state() { echo "$2" > "$STATE_DIRECTORY/$1"; }

# bumps a failure counter and prints the new count
count_failure() {
  local fails
  fails=$(( $(read_state "$1") + 1 ))
  write_state "$1" "$fails"
  echo "$fails"
}

# true if the action named $1 last ran more than $2 seconds ago (or never)
cooled_down() {
  local last
  last=$(read_state "$1-last")
  (( $(date +%s) - last > $2 ))
}

mark_done() { write_state "$1-last" "$(date +%s)"; }

peer_ssh() { ssh "${SSH_OPTS[@]}" "$PEER_HOST" "$@"; }

# our own lan link: if the router doesn't answer, any peer check is meaningless
lan_up() {
  local gateway
  gateway=$(ip route show default | awk '{print $3; exit}')
  [[ -n "$gateway" ]] && ping -c 2 -W 3 "$gateway" >/dev/null 2>&1
}

# restarts the peer's tailscaled if it's up on the lan but not answering over tailscale.
# skipped when our own tailscale isn't running, since then the peer isn't the problem
check_peer_tailscale() {
  local peer_ts_name="$1" fails
  tailscale status >/dev/null 2>&1 || { log "our own tailscale isn't running, skipping the peer's tailscale check"; return 0; }
  if tailscale ping -c 1 --timeout 10s "$peer_ts_name" >/dev/null 2>&1; then
    write_state tailscale-fails 0
    return 0
  fi
  fails=$(count_failure tailscale-fails)
  log "$peer_ts_name isn't answering over tailscale ($fails in a row)"
  (( fails >= FAILS_BEFORE_FIX )) || return 0
  if peer_ssh "tailscale status 2>&1 | grep -q 'Logged out'"; then
    log "$peer_ts_name's tailscale is logged out; a restart won't fix that, it needs 'sudo tailscale up' and a login"
    return 0
  fi
  log "restarting tailscaled on $peer_ts_name over lan ssh"
  peer_ssh "sudo -n systemctl restart tailscaled" || log "couldn't restart tailscaled on $peer_ts_name: ssh failed"
  write_state tailscale-fails 0
}

# reboots the peer at most once per $REBOOT_COOLDOWN_S, so a fault a reboot doesn't fix
# (a bad deploy, say) can't turn into a reboot loop
reboot_peer() {
  if ! cooled_down reboot "$REBOOT_COOLDOWN_S"; then
    log "would reboot $PEER_HOST but it was rebooted under $((REBOOT_COOLDOWN_S / 3600)) h ago; leaving it for a human"
    return 0
  fi
  log "rebooting $PEER_HOST: $1"
  mark_done reboot
  peer_ssh "sudo -n systemctl reboot" || log "couldn't reboot $PEER_HOST: ssh failed"
}
