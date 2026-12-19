"""
Prints every song with a tag, and the admin's playlists of them, as json.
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

with SessionLocal() as db:
    songs = db.query(MusicSong).filter(MusicSong.tags.any(MusicTag.name == sys.argv[1])).order_by(MusicSong.id).all()
    path_of = {song.id: song.file_path for song in songs}
    playlists = (
        db.query(MusicPlaylist)
        .filter(MusicPlaylist.rules.is_(None), MusicPlaylist.owner.has(MusicMember.user_id.isnot(None)))
        .order_by(MusicPlaylist.id)
    )
    print(json.dumps({
        "songs": {song.file_path: f"{song.artist} - {song.title}" for song in songs},
        "playlists": {
            playlist.name: [path_of[song_id] for song_id in playlist.song_ids if song_id in path_of] for playlist in playlists
        },
    }))
