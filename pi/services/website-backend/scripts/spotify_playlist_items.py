"""
Prints every song on a public spotify playlist as json. spotify's embed page stops at 100
songs; spotDL's own client gets them all.

Runs in spotDL's venv, not the backend's: /opt/spotdl/bin/python spotify_playlist_items.py <playlist id>
"""

import json
import sys

from spotdl.utils.spotify import SpotifyClient

SpotifyClient.init(client_id="", client_secret="")
client = SpotifyClient()
page = client.playlist_items(sys.argv[1])
items = page["items"]
while page["next"]:
    page = client.next(page)
    items.extend(page["items"])

songs = []
for item in items:
    track = item.get("track") or item.get("item")
    # podcasts and local files have no track to download
    if not track or not track.get("id") or track.get("is_local") or track.get("type", "track") != "track":
        continue
    artist = ", ".join(artist["name"] for artist in track["artists"])
    songs.append({"spotify_id": track["id"], "title": track["name"], "artist": artist})
print(json.dumps(songs))
