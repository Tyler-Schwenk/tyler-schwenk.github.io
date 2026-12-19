"""
Prints every song with a tag (path and size), and the admin's playlists of them, as json.
pi/scripts/pull_dj_songs.py reads it.

    docker exec website-backend-api python scripts/list_music_files.py dj
"""

import json
import os
import sys

# make app importable when run from the project root
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.database import SessionLocal
from app.models import MusicMember, MusicPlaylist, MusicSong, MusicTag
from app.music_files import songs_dir

with SessionLocal() as db:
    songs = db.query(MusicSong).filter(MusicSong.tags.any(MusicTag.name == sys.argv[1])).all()
    path_of = {song.id: song.file_path for song in songs}
    playlists = (
        db.query(MusicPlaylist)
        .filter(MusicPlaylist.rules.is_(None), MusicPlaylist.owner.has(MusicMember.user_id.isnot(None)))
        .order_by(MusicPlaylist.id)
    )
    tagged = [(playlist.name, [path_of[i] for i in playlist.song_ids if i in path_of]) for playlist in playlists]
    print(json.dumps({
        "songs": {song.file_path: (songs_dir() / song.file_path).stat().st_size for song in songs},
        "playlists": [{"name": name, "songs": paths} for name, paths in tagged if paths],
    }))
