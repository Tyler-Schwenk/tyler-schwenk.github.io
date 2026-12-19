"""
Adds a folder of songs to the music library as the admin, skipping any it's already got.

    docker exec website-backend-api python scripts/import_music.py /app/music/import
"""

import argparse
import os
import shutil
import sys
import tempfile
from pathlib import Path

# make app importable when run from the project root
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.database import SessionLocal, init_db
from app.dependencies import admin_music_member
from app.models import User
from app.music_files import BadAudioError, DuplicateSongError, add_file, incoming_dir

AUDIO_SUFFIXES = {".mp3", ".flac", ".m4a", ".ogg", ".opus", ".wav", ".aif", ".aiff"}

parser = argparse.ArgumentParser(description="add a folder of songs to the music library")
parser.add_argument("folder", type=Path)
parser.add_argument("--source", choices=["upload", "youtube"], default="upload", help="where they came from")
args = parser.parse_args()

init_db()
added = 0
with SessionLocal() as db:
    admin = db.query(User).filter(User.is_superuser.is_(True)).first()
    if admin is None:
        sys.exit("no admin account to add them as -- make one with scripts/create_admin.py")
    member = admin_music_member(db, admin.email)
    for path in sorted(args.folder.rglob("*")):
        # macs leave a ._ file next to each one on a usb stick
        if path.suffix.lower() not in AUDIO_SUFFIXES or path.name.startswith("._"):
            continue
        with tempfile.TemporaryDirectory(dir=incoming_dir()) as folder:
            copy = Path(shutil.copy(path, Path(folder) / f"import{path.suffix.lower()}"))
            try:
                song = add_file(db, copy, path.name, member, args.source)
                added += 1
                print(f"added    {song.artist} - {song.title}")
            except DuplicateSongError as err:
                print(f"skipped  {path.name}: {err}")
            except BadAudioError as err:
                print(f"failed   {path.name}: {err}")
print(f"{added} added")
