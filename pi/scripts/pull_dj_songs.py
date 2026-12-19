"""
Copies the music library's songs tagged "dj" from fart-pi to this laptop, for rekordbox.

Only gets what's new or changed, and prints it. Never deletes: songs that have lost the tag
are listed, so rekordbox doesn't lose a file it's got cues on. See
pi/docs/services/music-library.md.

Usage, from the repo root:
    python pi/scripts/pull_dj_songs.py
    python pi/scripts/pull_dj_songs.py --tag warmup --to D:/warmup
"""

import argparse
import shlex
import subprocess
import sys
import tarfile
from pathlib import Path

DEFAULT_HOST = "tyler@fart-pi.taila4ff35.ts.net"
DEFAULT_FOLDER = Path.home() / "Music" / "dj-library"
REMOTE_SONGS_DIR = "/mnt/ssd/music/songs"


def tagged_files(host: str, tag: str) -> dict[str, int]:
    """every tagged song's path and size."""
    command = f"docker exec website-backend-api python scripts/list_music_files.py {shlex.quote(tag)}"
    result = subprocess.run(["ssh", host, command], capture_output=True, text=True, encoding="utf-8", check=False)
    if result.returncode != 0:
        sys.exit(f"couldn't list songs on {host}: {result.stderr.strip()} -- check tailscale's on and the backend's up")
    rows = (line.split("\t", 1) for line in result.stdout.splitlines())
    return {path: int(size) for size, path in rows}


def copy(host: str, paths: list[str], folder: Path) -> None:
    command = f"tar -cf - -C {REMOTE_SONGS_DIR} --verbatim-files-from -T -"
    ssh = subprocess.Popen(["ssh", host, command], stdin=subprocess.PIPE, stdout=subprocess.PIPE)
    ssh.stdin.write("\n".join(paths).encode("utf-8"))
    ssh.stdin.close()
    with tarfile.open(fileobj=ssh.stdout, mode="r|", encoding="utf-8") as archive:
        for member in archive:
            archive.extract(member, folder, filter="data")
            print(f"  {member.name}")
    if ssh.wait() != 0:
        sys.exit("some songs didn't copy -- run it again, it picks up where it left off")


def main() -> None:
    parser = argparse.ArgumentParser(description="copy tagged songs from the pi, for rekordbox")
    parser.add_argument("--tag", default="dj")
    parser.add_argument("--to", type=Path, default=DEFAULT_FOLDER)
    parser.add_argument("--host", default=DEFAULT_HOST)
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")

    wanted = tagged_files(args.host, args.tag)
    args.to.mkdir(parents=True, exist_ok=True)
    have = {path.relative_to(args.to).as_posix(): path.stat().st_size for path in args.to.rglob("*") if path.is_file()}
    missing = [path for path, size in wanted.items() if have.get(path) != size]
    print(f"{len(wanted)} songs tagged {args.tag}, {len(missing)} to copy to {args.to}")
    if missing:
        copy(args.host, missing, args.to)
    for path in sorted(have.keys() - wanted.keys()):
        print(f"no longer tagged, still here: {path}")


if __name__ == "__main__":
    main()
