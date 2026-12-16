#!/bin/bash
# installs or updates peer watch on fart-pi or displaytop. safe to re-run. from the repo root on
# the windows pc:
#
#   scp -r pi/services/peer-watch tyler@<machine>:~/setup/
#   ssh tyler@<machine> "sudo bash ~/setup/peer-watch/install.sh"
#
# each machine needs ssh key access to the other first. see pi/docs/services/peer-watch.md.
set -euo pipefail

RUN_USER="tyler"
LIB_DIR="/usr/local/lib/peer-watch"
UNIT_DIR="/etc/systemd/system"
WATCH_INTERVAL="2min"
BACKUP_TIME="*-*-* 03:30:00"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [ "$(id -u)" -ne 0 ]; then
  echo "run as root (sudo): it installs systemd units." >&2
  exit 1
fi

case "$(hostname)" in
  fart-pi) watch_script="watch-displaytop.sh" ;;
  displaytop) watch_script="watch-fart-pi.sh" ;;
  *) echo "peer watch only knows fart-pi and displaytop, not $(hostname)." >&2; exit 1 ;;
esac

install -d "$LIB_DIR"
install -m 644 "$SCRIPT_DIR/peer-watch-lib.sh" "$LIB_DIR/"
install -m 755 "$SCRIPT_DIR/$watch_script" "$SCRIPT_DIR/backup-fart-pi.sh" "$LIB_DIR/"

cat > "$UNIT_DIR/peer-watch.service" <<UNIT
[Unit]
Description=Peer watch: check the other house machine and fix what it can
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
User=$RUN_USER
StateDirectory=peer-watch
ExecStart=$LIB_DIR/$watch_script
UNIT

cat > "$UNIT_DIR/peer-watch.timer" <<UNIT
[Unit]
Description=Run peer watch every $WATCH_INTERVAL

[Timer]
OnBootSec=5min
OnUnitActiveSec=$WATCH_INTERVAL

[Install]
WantedBy=timers.target
UNIT

timers="peer-watch.timer"

if [ "$(hostname)" = "displaytop" ]; then
  cat > "$UNIT_DIR/peer-watch-backup.service" <<UNIT
[Unit]
Description=Back up fart-pi's database, media and secrets to displaytop
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
User=$RUN_USER
ExecStart=$LIB_DIR/backup-fart-pi.sh
UNIT

  cat > "$UNIT_DIR/peer-watch-backup.timer" <<UNIT
[Unit]
Description=Back up fart-pi nightly

[Timer]
OnCalendar=$BACKUP_TIME
Persistent=true

[Install]
WantedBy=timers.target
UNIT
  timers="$timers peer-watch-backup.timer"
fi

systemctl daemon-reload
# shellcheck disable=SC2086
systemctl enable --now $timers
echo "peer watch on $(hostname) running $watch_script every $WATCH_INTERVAL. logs: journalctl -u peer-watch -n 30 --no-pager"
