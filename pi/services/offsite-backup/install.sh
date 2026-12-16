#!/bin/bash
# installs or updates the offsite backup on fart-pi. safe to re-run. from the repo root on the
# windows pc:
#
#   scp -r pi/services/offsite-backup tyler@192.168.1.116:~/setup/
#   ssh tyler@192.168.1.116 "sudo bash ~/setup/offsite-backup/install.sh"
#
# ~tyler/.config/restic/mattbot-password and the restic repo have to exist first. see
# pi/docs/services/offsite-backup.md.
set -euo pipefail

RUN_USER="tyler"
SCRIPT="/usr/local/lib/offsite-backup/backup.sh"
UNIT_DIR="/etc/systemd/system"
BACKUP_TIME="*-*-* 04:30:00"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [ "$(id -u)" -ne 0 ]; then
  echo "run as root (sudo): it installs systemd units." >&2
  exit 1
fi
if [ ! -s "/home/$RUN_USER/.config/restic/mattbot-password" ]; then
  echo "the restic password file is missing. set up the repo first (see the runbook), then re-run." >&2
  exit 1
fi

command -v restic >/dev/null || apt-get install -y -qq restic
install -D -m 755 "$SCRIPT_DIR/backup.sh" "$SCRIPT"

cat > "$UNIT_DIR/offsite-backup.service" <<UNIT
[Unit]
Description=Encrypted backup of fart-pi to mattbot
After=network-online.target tailscaled.service
Wants=network-online.target

[Service]
Type=oneshot
User=$RUN_USER
ExecStart=$SCRIPT
UNIT

cat > "$UNIT_DIR/offsite-backup.timer" <<UNIT
[Unit]
Description=Back up fart-pi to mattbot nightly

[Timer]
OnCalendar=$BACKUP_TIME
Persistent=true

[Install]
WantedBy=timers.target
UNIT

systemctl daemon-reload
systemctl enable --now offsite-backup.timer
echo "offsite backup runs at 04:30. logs: journalctl -u offsite-backup -n 30 --no-pager"
