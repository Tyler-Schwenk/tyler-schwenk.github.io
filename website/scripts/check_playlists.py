"""
checks which songs on spotify playlists are already on the rekordbox usb or the laptop,
and writes the lot to input/opium-den/playlists/tracker.csv. how it matches songs:
website/docs/OPIUM_DEN.md, "Playlist Tracker".

usage (from anywhere, usb plugged in): python website/scripts/check_playlists.py [--usb D:/] [--download]
--download also gets the missing songs, with the spotdl in the playlists folder's .venv
"""

import argparse
import csv
import json
import re
import struct
import subprocess
import sys
import unicodedata
import urllib.request
from collections import Counter
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path

PLAYLISTS_DIR = Path(__file__).resolve().parent.parent.parent / "input" / "opium-den" / "playlists"
CONFIG_PATH = PLAYLISTS_DIR / "playlists.json"
TRACKER_PATH = PLAYLISTS_DIR / "tracker.csv"
DOWNLOADS_DIR = PLAYLISTS_DIR / "downloaded"
SPOTDL_PATH = PLAYLISTS_DIR / ".venv" / "Scripts" / "spotdl.exe"

PLAYLIST_URL = "https://open.spotify.com/playlist/"
TRACK_URL = "https://open.spotify.com/track/"
EMBED_URL = "https://open.spotify.com/embed/playlist/"
# spotify's embed page only lists this many songs
EMBED_MAX_TRACKS = 100
FETCH_TIMEOUT_S = 20

# table numbers and layout of rekordbox's export.pdb:
# https://djl-analysis.deepsymmetry.org/rekordbox-export-analysis/exports.html
TRACKS_TABLE, ARTISTS_TABLE, PLAYLISTS_TABLE, ENTRIES_TABLE = 0, 2, 7, 8
PAGE_HEADER_BYTES = 40
ROWS_PER_GROUP = 16
ROW_GROUP_BYTES = 36
TITLE_STRING_INDEX = 17


@dataclass
class Song:
    artist: str
    title: str
    place: str
    url: str = ""


class RekordboxExport:
    """reads the tables of a usb's export.pdb."""

    def __init__(self, path: Path) -> None:
        self.data = path.read_bytes()
        self.page_bytes = self.u32(4)
        self.pages = {}
        for i in range(self.u32(8)):
            table, _, first, last = struct.unpack_from("<4I", self.data, 28 + 16 * i)
            self.pages[table] = (first, last)

    def u16(self, offset: int) -> int:
        return struct.unpack_from("<H", self.data, offset)[0]

    def u32(self, offset: int) -> int:
        return struct.unpack_from("<I", self.data, offset)[0]

    def text(self, offset: int) -> str:
        kind = self.data[offset]
        if kind & 1:
            return self.data[offset + 1 : offset + (kind >> 1)].decode("latin1")
        raw = self.data[offset + 4 : offset + self.u16(offset + 1)]
        return raw.decode("utf-16-le" if kind == 0x90 else "latin1")

    def rows(self, table: int) -> Iterator[int]:
        """offsets of a table's rows, skipping deleted ones."""
        page, last = self.pages[table]
        while True:
            start = page * self.page_bytes
            if self.u32(start + 8) == table and not self.data[start + 27] & 0x40:
                yield from self.page_rows(start)
            if page == last:
                return
            page = self.u32(start + 12)

    def page_rows(self, start: int) -> Iterator[int]:
        count, large_count = self.data[start + 24], self.u16(start + 34)
        if large_count != 0x1FFF:
            count = max(count, large_count)
        for i in range(count):
            group_end = start + self.page_bytes - (i // ROWS_PER_GROUP) * ROW_GROUP_BYTES
            slot = i % ROWS_PER_GROUP
            if self.u16(group_end - 4) >> slot & 1:
                yield start + PAGE_HEADER_BYTES + self.u16(group_end - 6 - 2 * slot)

    def songs(self) -> list[Song]:
        artists = {}
        for row in self.rows(ARTISTS_TABLE):
            name_offset = self.data[row + 9] if self.u16(row) == 0x60 else self.u16(row + 10)
            artists[self.u32(row + 4)] = self.text(row + name_offset)
        names = {self.u32(row + 12): self.text(row + 20) for row in self.rows(PLAYLISTS_TABLE)}
        playlists: dict[int, list[str]] = {}
        for row in self.rows(ENTRIES_TABLE):
            playlists.setdefault(self.u32(row + 4), []).append(names[self.u32(row + 8)].strip())
        songs = []
        for row in self.rows(TRACKS_TABLE):
            title = self.text(row + self.u16(row + 0x5E + 2 * TITLE_STRING_INDEX))
            place = ", ".join(playlists.get(self.u32(row + 0x48), ["no playlist"]))
            songs.append(Song(artists.get(self.u32(row + 0x44), ""), title, place))
        return songs


def fetch_playlist(playlist_id: str) -> tuple[str, list[Song]]:
    """a public playlist's name and songs, off its embed page (no spotify login needed)."""
    request = urllib.request.Request(EMBED_URL + playlist_id, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(request, timeout=FETCH_TIMEOUT_S) as response:
        page = response.read().decode("utf-8")
    match = re.search(r'__NEXT_DATA__"[^>]*>(.*?)</script>', page, re.DOTALL)
    props = json.loads(match[1])["props"]["pageProps"] if match else {}
    if "state" not in props:
        sys.exit(f"couldn't read playlist {playlist_id}: no song list on its embed page. check it's public and the id is right")
    entity = props["state"]["data"]["entity"]
    return entity["name"], [
        Song(t["subtitle"].replace("\xa0", " "), t["title"], "", TRACK_URL + t["uri"].split(":")[-1])
        for t in entity["trackList"]
    ]


def words(text: str) -> set[str]:
    """lowercase words without accents, apostrophes or plurals, so "Knights" finds "Knight"."""
    plain = unicodedata.normalize("NFKD", text.lower()).encode("ascii", "ignore").decode()
    return {word.rstrip("s") or word for word in re.findall(r"[a-z0-9]+", plain.replace("'", ""))}


def base_title(title: str) -> set[str]:
    """a title's words without the version, "Passion - Naked Mix" -> {passion}."""
    return words(re.split(r" - | ?\(", title)[0]) or words(title)


def is_same_song(wanted: Song, owned: Song) -> bool:
    if not base_title(wanted.title) <= words(owned.title):
        return False
    if words(wanted.artist) & words(f"{owned.artist} {owned.title}"):
        return True
    # files with no artist tag only count if the whole title is the song's
    untagged_title = re.sub(r"^\d+_", "", owned.title)
    return not owned.artist and base_title(untagged_title) == base_title(wanted.title)


def find_song(wanted: Song, usb: list[Song], laptop: list[Song]) -> tuple[str, list[Song]]:
    """where a song is, and the files it matched."""
    for place, owned_songs in (("on usb", usb), ("laptop only", laptop)):
        matches = [song for song in owned_songs if is_same_song(wanted, song)]
        exact = [song for song in matches if words(wanted.title) <= words(f"{song.artist} {song.title}")]
        if exact:
            return place, exact
        if matches:
            return f"{place}, check version", matches
    return "missing", []


def laptop_songs(folders: list[str]) -> list[Song]:
    return [
        Song("", path.stem, str(path)) for folder in folders for path in (PLAYLISTS_DIR / folder).rglob("*.mp3")
    ]


def download(playlist_name: str, songs: list[Song]) -> None:
    """a song that fails just stays missing in the tracker, so the next run tries it again."""
    folder = DOWNLOADS_DIR / "_".join(re.findall(r"\w+", playlist_name.lower().replace("'", "")))
    output = f"{folder}/{{artists}} - {{title}}.{{output-ext}}"
    subprocess.run([SPOTDL_PATH, "download", *(song.url for song in songs), "--output", output], check=False)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--usb", type=Path, default=Path("D:/"))
    parser.add_argument("--download", action="store_true", help="download the missing songs")
    args = parser.parse_args()
    export_path = args.usb / "PIONEER" / "rekordbox" / "export.pdb"
    if not export_path.exists():
        sys.exit(f"no rekordbox export at {export_path}. plug the usb in, or pass its drive with --usb E:/")
    if args.download and not SPOTDL_PATH.exists():
        sys.exit(f"can't download, no spotdl at {SPOTDL_PATH}. remake the .venv, see the README.md in {PLAYLISTS_DIR}")
    sys.stdout.reconfigure(encoding="utf-8", line_buffering=True)

    config = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    usb = RekordboxExport(export_path).songs()
    laptop = laptop_songs(config["laptop_folders"])

    rows = []
    for playlist_id in config["playlist_ids"]:
        name, songs = fetch_playlist(playlist_id)
        if len(songs) >= EMBED_MAX_TRACKS:
            print(f"{name}: only the first {EMBED_MAX_TRACKS} songs checked, spotify's embed page stops there")
        found = [find_song(song, usb, laptop) for song in songs]
        missing = [song for song, (status, _) in zip(songs, found, strict=True) if status == "missing"]
        if args.download and missing:
            print(f"{name}: downloading {len(missing)} missing songs")
            download(name, missing)
            laptop = laptop_songs(config["laptop_folders"])
            found = [find_song(song, usb, laptop) for song in songs]
        for position, (song, (status, matches)) in enumerate(zip(songs, found, strict=True), 1):
            matched = "; ".join(f"[{m.place}] " + " - ".join(filter(None, (m.artist, m.title))) for m in matches)
            rows.append([name, position, song.artist, song.title, status, matched, PLAYLIST_URL + playlist_id])
        print(f"{name}: {len(songs)} songs, {dict(Counter(status for status, _ in found))}")

    with TRACKER_PATH.open("w", newline="", encoding="utf-8-sig") as file:
        writer = csv.writer(file)
        writer.writerow(["playlist", "position", "artist", "title", "status", "matched", "playlist link"])
        writer.writerows(rows)
    print(f"wrote {TRACKER_PATH}")


if __name__ == "__main__":
    main()
