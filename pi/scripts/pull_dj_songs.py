"""
Copies the music library's songs tagged "dj" from fart-pi to this laptop, for rekordbox.

Only gets what's new or changed, and prints it. Never deletes a song: ones that have lost the
tag are listed, so rekordbox doesn't lose a file it's got cues on. Tyler's playlists are
written to _playlists/ as .m3u8 files, to import into rekordbox. See
pi/docs/services/music-library.md.

Usage, from the repo root:
    python pi/scripts/pull_dj_songs.py
    python pi/scripts/pull_dj_songs.py --tag warmup --to D:/warmup
"""

import argparse
import json
import re
import shlex
import subprocess
import sys
import tarfile
from pathlib import Path

DEFAULT_HOST = "tyler@fart-pi.taila4ff35.ts.net"
DEFAULT_FOLDER = Path.home() / "Music" / "dj-library"
REMOTE_SONGS_DIR = "/mnt/ssd/music/songs"
PLAYLISTS_FOLDER = "_playlists"


def tagged_library(host: str, tag: str) -> dict:
    """every tagged song's path and size, and the playlists they're on."""
    command = f"docker exec website-backend-api python scripts/list_music_files.py {shlex.quote(tag)}"
    result = subprocess.run(["ssh", host, command], capture_output=True, text=True, encoding="utf-8", check=False)
    if result.returncode != 0:
        sys.exit(f"couldn't list songs on {host}: {result.stderr.strip()} -- check tailscale's on and the backend's up")
    return json.loads(result.stdout)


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


def write_playlists(playlists: list[dict], folder: Path) -> None:
    """one .m3u8 per playlist, replacing the last run's."""
    playlists_dir = folder / PLAYLISTS_FOLDER
    playlists_dir.mkdir(exist_ok=True)
    for old in playlists_dir.glob("*.m3u8"):
        old.unlink()
    for playlist in playlists:
        name = re.sub(r'[<>:"/\\|?*]', "_", playlist["name"])
        path = playlists_dir / f"{name}.m3u8"
        songs = [str((folder / song).resolve()) for song in playlist["songs"]]
        path.write_text("\n".join(["#EXTM3U", *songs]) + "\n", encoding="utf-8")
        print(f"playlist: {path.name}, {len(songs)} songs")


def main() -> None:
    parser = argparse.ArgumentParser(description="copy tagged songs from the pi, for rekordbox")
    parser.add_argument("--tag", default="dj")
    parser.add_argument("--to", type=Path, default=DEFAULT_FOLDER)
    parser.add_argument("--host", default=DEFAULT_HOST)
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")

    library = tagged_library(args.host, args.tag)
    wanted = library["songs"]
    args.to.mkdir(parents=True, exist_ok=True)
    have = {path.relative_to(args.to).as_posix(): path.stat().st_size for path in args.to.rglob("*") if path.is_file() and path.suffix != ".m3u8"}
    missing = [path for path, size in wanted.items() if have.get(path) != size]
    print(f"{len(wanted)} songs tagged {args.tag}, {len(missing)} to copy to {args.to}")
    if missing:
        copy(args.host, missing, args.to)
    for path in sorted(have.keys() - wanted.keys()):
        print(f"no longer tagged, still here: {path}")
    write_playlists(library["playlists"], args.to)


if __name__ == "__main__":
    main()
