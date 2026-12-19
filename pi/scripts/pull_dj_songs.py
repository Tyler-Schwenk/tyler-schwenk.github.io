"""
Copies the music library's songs tagged "dj" from fart-pi to this laptop, for rekordbox: a
folder per playlist of Tyler's with its songs in it, numbered in order, and one for songs on
none of them.

Only gets files that aren't here yet, and prints them. Never deletes or overwrites: ones that
have left a playlist or lost the tag are listed, so rekordbox doesn't lose a file it's got cues
on. See pi/docs/services/music-library.md.

Usage, from the repo root:
    python pi/scripts/pull_dj_songs.py
    python pi/scripts/pull_dj_songs.py --tag warmup --to D:/warmup
"""

import argparse
import json
import re
import shlex
import shutil
import subprocess
import sys
import tarfile
from pathlib import Path, PurePosixPath

DEFAULT_HOST = "tyler@fart-pi.taila4ff35.ts.net"
DEFAULT_FOLDER = Path.home() / "Music" / "dj-library"
REMOTE_SONGS_DIR = "/mnt/ssd/music/songs"
NO_PLAYLIST_FOLDER = "Not on a playlist"
PARTIAL_SUFFIX = ".partial"
MAX_NAME_LENGTH = 120


def tagged_library(host: str, tag: str) -> dict:
    """every tagged song ({path on the pi: "artist - title"}), and which are on each playlist."""
    command = f"docker exec website-backend-api python scripts/list_music_files.py {shlex.quote(tag)}"
    result = subprocess.run(["ssh", host, command], capture_output=True, text=True, encoding="utf-8", check=False)
    if result.returncode != 0:
        sys.exit(f"couldn't list songs on {host}: {result.stderr.strip()} -- check tailscale's on and the backend's up")
    return json.loads(result.stdout)


def safe_name(text: str) -> str:
    """a file or folder name that works on windows and the usb stick."""
    return re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", text)[:MAX_NAME_LENGTH].strip(" .") or "_"


def planned_files(library: dict, folder: Path) -> dict[Path, str]:
    """where each song goes, and its path on the pi. a song on two playlists goes in both."""
    on_playlist = {song for songs in library["playlists"].values() for song in songs}
    leftover = [song for song in library["songs"] if song not in on_playlist]
    planned = {}
    for playlist, songs in [*library["playlists"].items(), (NO_PLAYLIST_FOLDER, leftover)]:
        playlist_dir = folder / safe_name(playlist)
        # a song keeps the number it came with when its playlist changes, since rekordbox knows it by that
        here = {without_number(path.name): path for path in playlist_dir.glob("*") if path.suffix != PARTIAL_SUFFIX}
        for number, song in enumerate(songs, start=1):
            name = f"{safe_name(library['songs'][song])}{PurePosixPath(song).suffix}"
            planned[here.get(name) or playlist_dir / f"{number:03d} - {name}"] = song
    return planned


def without_number(filename: str) -> str:
    return re.sub(r"^\d{3} - ", "", filename)


def copy_songs(host: str, missing: dict[Path, str]) -> None:
    destinations: dict[str, list[Path]] = {}
    for path, song in missing.items():
        destinations.setdefault(song, []).append(path)
    command = f"tar -cf - -C {REMOTE_SONGS_DIR} --verbatim-files-from -T -"
    ssh = subprocess.Popen(["ssh", host, command], stdin=subprocess.PIPE, stdout=subprocess.PIPE)
    ssh.stdin.write("\n".join(destinations).encode("utf-8"))
    ssh.stdin.close()
    with tarfile.open(fileobj=ssh.stdout, mode="r|", encoding="utf-8") as archive:
        for member in archive:
            first, *others = destinations[member.name]
            first.parent.mkdir(parents=True, exist_ok=True)
            # under another name until it's all here, so one that got cut off isn't taken for done
            partial = first.with_name(first.name + PARTIAL_SUFFIX)
            with partial.open("wb") as file:
                shutil.copyfileobj(archive.extractfile(member), file)
            for other in others:
                other.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy(partial, other)
            partial.replace(first)
            print(f"  {first.parent.name}: {first.name}")
    if ssh.wait() != 0:
        sys.exit("some songs didn't copy -- run it again, it picks up where it left off")


def main() -> None:
    parser = argparse.ArgumentParser(description="copy tagged songs from the pi, for rekordbox")
    parser.add_argument("--tag", default="dj")
    parser.add_argument("--to", type=Path, default=DEFAULT_FOLDER)
    parser.add_argument("--host", default=DEFAULT_HOST)
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")

    library = tagged_library(args.host, args.tag)
    planned = planned_files(library, args.to)
    missing = {path: song for path, song in planned.items() if not path.exists()}
    print(f"{len(library['songs'])} songs tagged {args.tag}, {len(missing)} files to copy to {args.to}")
    if missing:
        copy_songs(args.host, missing)
    for path in sorted(set(args.to.rglob("*")) - planned.keys()):
        if path.is_file():
            print(f"not on that playlist any more, still here: {path.relative_to(args.to)}")


if __name__ == "__main__":
    main()
