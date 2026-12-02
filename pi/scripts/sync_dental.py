"""
Copies Tyler's dental records from the laptop to fart-pi's SSD, where the backend serves them
(behind the admin login or a share link) for tyler-schwenk.com/dental.

Sends records.json and only the files it lists, so anything else in the folder stays on the
laptop. The Pi's copy is replaced as a whole: what's uploaded lands in a staging folder first,
and only once that's all there does it swap in, so a dropped connection leaves the old copy
alone. Files the manifest no longer lists are gone from the Pi afterwards. Running it twice
does nothing new.

Needs `tar` and `ssh` on the PATH (both ship with Windows 10+) and an ssh key for the Pi.

Usage, from the repo root:
    python pi/scripts/sync_dental.py
    python pi/scripts/sync_dental.py --host tyler@fart-pi.taila4ff35.ts.net   (away from home)

See pi/docs/services/dental-records.md.
"""

import argparse
import json
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_SOURCE_DIR = REPO_ROOT / "input" / "dental"
MANIFEST_FILENAME = "records.json"
DEFAULT_HOST = "tyler@192.168.1.116"
# the host side of the backend's /app/dental mount (pi/services/website-backend/docker-compose.yml)
REMOTE_DIR = "/mnt/ssd/dental"
# in the ssh user's home, since /mnt/ssd itself is root's
REMOTE_STAGING_DIR = "$HOME/.dental-incoming"

# the remote side: unpack into staging, then swap it into the live folder. the live folder
# itself is never replaced (only emptied and refilled) because the container's bind mount
# points at that exact directory. docker makes it as root the first time the backend starts,
# so it's handed to the ssh user once (passwordless sudo, which deploy-remote.sh needs too).
# 700 since these are medical records; the container runs as root, so it can still read it.
# one line, since newlines in an ssh argument don't survive windows' command line quoting
REMOTE_SCRIPT = "; ".join(
    [
        "set -eu",
        f"rm -rf {REMOTE_STAGING_DIR}",
        f"mkdir -p {REMOTE_STAGING_DIR}",
        f'[ -d {REMOTE_DIR} ] && [ -w {REMOTE_DIR} ] || sudo -n install -d -o "$(id -un)" -g "$(id -gn)" -m 700 {REMOTE_DIR}',
        f'[ -w {REMOTE_DIR} ] || sudo -n chown "$(id -un):$(id -gn)" {REMOTE_DIR}',
        f"tar -xf - -C {REMOTE_STAGING_DIR}",
        f"find {REMOTE_DIR} -mindepth 1 -delete",
        f"cp -a {REMOTE_STAGING_DIR}/. {REMOTE_DIR}/",
        f"rm -rf {REMOTE_STAGING_DIR}",
        f"chmod -R u=rwX,go= {REMOTE_DIR}",
        f'echo "synced $(find {REMOTE_DIR} -type f | wc -l) files to {REMOTE_DIR}"',
    ]
)


def listed_files(source_dir: Path) -> list[str]:
    """
    The manifest plus every file it lists, as paths relative to the source folder.

    Args:
        source_dir: The folder holding records.json and the files.

    Returns:
        list[str]: records.json first, then each record's file.

    Raises:
        SystemExit: If the manifest is missing or unreadable, or lists files that aren't there.
    """
    manifest_path = source_dir / MANIFEST_FILENAME
    if not manifest_path.is_file():
        sys.exit(f"no {MANIFEST_FILENAME} in {source_dir} -- write the manifest first (pi/docs/services/dental-records.md)")
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        files = [record["file"] for record in manifest["records"]]
    except (json.JSONDecodeError, KeyError, TypeError) as exc:
        sys.exit(f"{manifest_path} can't be read ({exc}) -- fix it before syncing")
    missing = [name for name in files if not (source_dir / name).is_file()]
    if missing:
        sys.exit(f"{MANIFEST_FILENAME} lists files that aren't in {source_dir}: {missing} -- add them or fix the paths")
    return [MANIFEST_FILENAME, *files]


def sync(source_dir: Path, host: str) -> None:
    """
    Streams the files to the Pi as a tar over one ssh connection and swaps them in there.

    Args:
        source_dir: The folder holding records.json and the files.
        host: The ssh destination, like tyler@192.168.1.116.

    Raises:
        SystemExit: If tar or ssh fails, with what to check.
    """
    files = listed_files(source_dir)
    print(f"sending {len(files)} files from {source_dir} to {host}:{REMOTE_DIR}")
    tar = subprocess.Popen(["tar", "-cf", "-", "-C", str(source_dir), *files], stdout=subprocess.PIPE)
    ssh = subprocess.run(["ssh", host, REMOTE_SCRIPT], stdin=tar.stdout, check=False)
    tar.stdout.close()
    tar_code = tar.wait()
    if tar_code != 0:
        sys.exit(f"tar failed (exit {tar_code}) -- check the files in {source_dir} are readable; the Pi's copy wasn't changed")
    if ssh.returncode != 0:
        sys.exit(f"ssh to {host} failed (exit {ssh.returncode}) -- check you're on the home network or tailnet and the SSD is mounted")


def main() -> None:
    """Reads the arguments and syncs."""
    parser = argparse.ArgumentParser(description="Copy the dental records to fart-pi.")
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE_DIR, help=f"folder with {MANIFEST_FILENAME} (default: input/dental)")
    parser.add_argument("--host", default=DEFAULT_HOST, help=f"ssh destination (default: {DEFAULT_HOST})")
    args = parser.parse_args()
    sync(args.source.resolve(), args.host)


if __name__ == "__main__":
    main()
