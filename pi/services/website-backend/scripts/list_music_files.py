"""
Prints the size and path of every song with a tag, tab separated. pi/scripts/pull_dj_songs.py reads it.

    docker exec website-backend-api python scripts/list_music_files.py dj
"""

import os
import sys

# make app importable when run from the project root
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.database import SessionLocal
from app.models import MusicSong, MusicTag

sys.stdout.reconfigure(encoding="utf-8")
with SessionLocal() as db:
    for song in db.query(MusicSong).filter(MusicSong.tags.any(MusicTag.name == sys.argv[1])).order_by(MusicSong.file_path):
        print(f"{song.size_bytes}\t{song.file_path}")
