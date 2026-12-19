"""
The music library: logins, adding and tagging songs, playlists, and downloads (with
spotify and spotDL faked).
"""

import shutil
import subprocess

import pytest
from app import music_downloads
from app.config import settings
from app.database import SessionLocal
from app.models import MusicSong
from app.music_downloads import DownloadError, WantedSong, parse_spotify_link, worker
from app.music_files import is_same_song, songs_dir

from tests.conftest import NO_BEARER_TOKEN_STATUSES

needs_ffmpeg = pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="needs ffmpeg")

PASSWORD = "dig-the-crates"
PLAYLIST_URL = "https://open.spotify.com/playlist/2B0d1rHXmYEdexIsRxwqag?si=abc"


@pytest.fixture(autouse=True)
def empty_library():
    shutil.rmtree(settings.MUSIC_DIR, ignore_errors=True)


def make_audio(path, title=None, artist=None, pitch_hz=440, **tags):
    """a one second beep with tags."""
    names = {"title": title, "artist": artist, **tags}
    metadata = [arg for name, value in names.items() if value for arg in ("-metadata", f"{name}={value}")]
    source = ["-f", "lavfi", "-i", f"sine=frequency={pitch_hz}:duration=1"]
    subprocess.run(["ffmpeg", "-v", "error", "-y", *source, *metadata, str(path)], check=True)
    return path


def upload(client, headers, path, **data):
    with path.open("rb") as file:
        return client.post("/music/songs", files={"file": (path.name, file)}, data=data, headers=headers)


def upload_beeps(client, headers, folder, names):
    """a song per name, all by Edo, and their ids."""
    paths = [make_audio(folder / f"{name}.mp3", name, "Edo", 300 + i) for i, name in enumerate(names)]
    return [upload(client, headers, path).json()["id"] for path in paths]


@pytest.fixture
def kyle(client, admin_headers):
    """someone the admin let in, as their Authorization header."""
    new = {"name": "Kyle", "username": "kyle", "password": PASSWORD}
    assert client.post("/music/members", json=new, headers=admin_headers).status_code == 201
    response = client.post("/music/login", data={"username": "Kyle", "password": PASSWORD})
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_nobody_gets_in_without_a_login(client):
    for path in ("songs", "tags", "playlists", "downloads", "me", "members"):
        assert client.get(f"/music/{path}").status_code in NO_BEARER_TOKEN_STATUSES
    assert client.get("/music/songs/1/audio").status_code == 422
    for key in ("nope", "1-abc", "\u00b2-abc"):
        assert client.get("/music/songs/1/audio", params={"key": key}).status_code == 401


def test_a_member_only_gets_the_library(client, admin_headers, kyle):
    assert client.get("/music/me", headers=kyle).json()["name"] == "Kyle"
    assert client.get("/music/members", headers=kyle).status_code == 403
    assert client.get("/presence", headers=kyle).status_code == 403
    assert client.get("/music/me", headers=admin_headers).json()["is_admin"] is True


@needs_ffmpeg
def test_turning_a_member_off_stops_their_login_and_links(client, admin_headers, kyle, tmp_path):
    song = upload(client, kyle, make_audio(tmp_path / "a.mp3", "Release", "Willo")).json()
    me = client.get("/music/me", headers=kyle).json()
    audio = {"url": f"/music/songs/{song['id']}/audio", "params": {"key": me["media_key"]}}
    assert client.get(**audio).status_code == 200
    ranged = client.get(**audio, headers={"Range": "bytes=0-9"})
    assert ranged.status_code == 206 and len(ranged.content) == 10

    client.patch(f"/music/members/{me['id']}", json={"is_active": False}, headers=admin_headers)
    assert client.get(**audio).status_code == 401
    assert client.get("/music/songs", headers=kyle).status_code == 401
    assert client.post("/music/login", data={"username": "kyle", "password": PASSWORD}).status_code == 403


def test_changing_a_password(client, kyle):
    change = {"current_password": "wrong", "new_password": "something-else"}
    assert client.put("/music/me/password", json=change, headers=kyle).status_code == 403
    change["current_password"] = PASSWORD
    assert client.put("/music/me/password", json=change, headers=kyle).status_code == 204
    assert client.post("/music/login", data={"username": "kyle", "password": "something-else"}).status_code == 200


@needs_ffmpeg
def test_uploading_reads_the_files_tags(client, admin_headers, tmp_path):
    path = make_audio(tmp_path / "a.mp3", "Fara: Live?", "O'Flynn", album="Aletheia", genre="House; Techno")
    song = upload(client, admin_headers, path).json()
    assert (song["title"], song["artist"], song["album"], song["source"]) == ("Fara: Live?", "O'Flynn", "Aletheia", "upload")
    tags = {tag["id"]: tag["name"] for tag in client.get("/music/tags", headers=admin_headers).json()}
    assert {tags[tag_id] for tag_id in song["tag_ids"]} == {"house", "techno"}
    assert (songs_dir() / "O'Flynn" / "Fara_ Live_.mp3").is_file()


@needs_ffmpeg
def test_untagged_wavs_become_flac_named_after_the_file(client, admin_headers, tmp_path):
    song = upload(client, admin_headers, make_audio(tmp_path / "03 - Edo - Sunday.wav")).json()
    assert (song["title"], song["artist"]) == ("Sunday", "Edo")
    with SessionLocal() as db:
        assert db.get(MusicSong, song["id"]).file_path == "Edo/Sunday.flac"


@needs_ffmpeg
def test_a_file_that_is_not_audio_is_refused(client, admin_headers, tmp_path):
    path = tmp_path / "notes.mp3"
    path.write_text("hello")
    assert upload(client, admin_headers, path).status_code == 400
    assert client.get("/music/songs", headers=admin_headers).json() == []


@needs_ffmpeg
def test_duplicates_are_refused_replaced_or_kept(client, admin_headers, tmp_path):
    first = upload(client, admin_headers, make_audio(tmp_path / "a.mp3", "Passion", "Amen")).json()
    client.patch("/music/songs", json={"song_ids": [first["id"]], "energy": 4}, headers=admin_headers)
    better = make_audio(tmp_path / "b.flac", "Passion (Original Mix)", "Amen", pitch_hz=500)
    assert upload(client, admin_headers, better).status_code == 409

    replaced = upload(client, admin_headers, better, on_duplicate="replace").json()
    assert replaced["id"] == first["id"] and replaced["energy"] == 4
    assert [path.name for path in (songs_dir() / "Amen").iterdir()] == ["Passion.flac"]

    other = make_audio(tmp_path / "c.mp3", "Passion", "Amen", pitch_hz=600)
    assert upload(client, admin_headers, other, on_duplicate="keep").json()["id"] != first["id"]
    # the exact same file is never worth having twice
    assert upload(client, admin_headers, other, on_duplicate="keep").status_code == 409


@needs_ffmpeg
def test_tagging_many_songs_at_once(client, admin_headers, kyle, tmp_path):
    ids = upload_beeps(client, admin_headers, tmp_path, ["one", "two"])
    tag = client.post("/music/tags", json={"kind": "activity", "name": "Cooking"}, headers=kyle).json()
    assert client.post("/music/tags", json={"kind": "activity", "name": "cooking"}, headers=kyle).json() == tag

    change = {"song_ids": ids, "energy": 5, "vocals": "instrumental", "add_tag_ids": [tag["id"]]}
    for song in client.patch("/music/songs", json=change, headers=kyle).json():
        assert (song["energy"], song["vocals"], song["sound"], song["tag_ids"]) == (5, "instrumental", None, [tag["id"]])
    # leaving energy out keeps it, null clears it
    song = client.patch("/music/songs", json={"song_ids": ids[:1], "vocals": None}, headers=kyle).json()[0]
    assert (song["energy"], song["vocals"]) == (5, None)
    assert client.patch("/music/songs", json={"song_ids": ids, "energy": 6}, headers=kyle).status_code == 422

    mix = {"name": "dinner", "rules": {"energy": [5], "tag_ids": [tag["id"]]}}
    client.post("/music/playlists", json=mix, headers=kyle)
    assert client.delete(f"/music/tags/{tag['id']}", headers=kyle).status_code == 403
    assert client.delete(f"/music/tags/{tag['id']}", headers=admin_headers).status_code == 204
    assert client.get("/music/songs", headers=kyle).json()[0]["tag_ids"] == []
    assert client.get("/music/playlists", headers=kyle).json()[0]["rules"]["tag_ids"] == []


@needs_ffmpeg
def test_playlists_keep_their_order_and_owner(client, admin_headers, kyle, tmp_path):
    a, b, c = upload_beeps(client, admin_headers, tmp_path, "abc")
    playlist = client.post("/music/playlists", json={"name": "sunset", "song_ids": [b, a, 999]}, headers=kyle).json()
    assert playlist["song_ids"] == [b, a] and playlist["rules"] is None
    url = f"/music/playlists/{playlist['id']}"
    assert client.post(f"{url}/songs", json={"song_ids": [a, c]}, headers=kyle).json()["song_ids"] == [b, a, c]
    assert client.patch(url, json={"song_ids": [c, b]}, headers=kyle).json()["song_ids"] == [c, b]
    assert client.patch(url, json={"name": "mine"}, headers=admin_headers).status_code == 403

    # kyle can't delete a song tyler added, and deleting one takes it off playlists
    assert client.delete(f"/music/songs/{c}", headers=kyle).status_code == 403
    assert client.delete(f"/music/songs/{c}", headers=admin_headers).status_code == 204
    assert client.get("/music/playlists", headers=kyle).json()[0]["song_ids"] == [b]
    assert not (songs_dir() / "Edo" / "c.mp3").exists()
    assert client.delete(url, headers=kyle).status_code == 204


@needs_ffmpeg
def test_renaming_a_song_changes_its_file_tags(client, admin_headers, tmp_path):
    song = upload(client, admin_headers, make_audio(tmp_path / "a.mp3", "Relese", "Willo")).json()
    renamed = client.patch(f"/music/songs/{song['id']}", json={"title": "Release"}, headers=admin_headers).json()
    assert (renamed["title"], renamed["artist"]) == ("Release", "Willo")
    path = songs_dir() / "Willo" / "Relese.mp3"
    probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format_tags=title", str(path)], capture_output=True, text=True, check=True)
    assert "Release" in probe.stdout


def test_telling_songs_apart():
    assert is_same_song("Passion (Original Mix)", "Amen", "Passion", "Amen")
    assert is_same_song("Angola (feat. Ces\u00e1ria \u00c9vora)", "Ginton, Ces\u00e1ria \u00c9vora", "Angola", "Ginton/Cesaria Evora")
    assert not is_same_song("Passion - Naked Mix", "Amen", "Passion", "Amen")
    assert not is_same_song("Release", "Willo", "Release", "Pearl Jam")
    assert not is_same_song("Группа крови", "Кино", "Звезда", "Кино")
    assert is_same_song("Burial", "Burial", "Burial", "Burial")


def test_spotify_links():
    assert parse_spotify_link(PLAYLIST_URL) == ("playlist", "2B0d1rHXmYEdexIsRxwqag")
    assert parse_spotify_link("https://open.spotify.com/intl-de/track/11dFghVXANMlKmJXsNCbNl") == ("track", "11dFghVXANMlKmJXsNCbNl")
    assert parse_spotify_link("https://example.com/playlist/2B0d1rHXmYEdexIsRxwqag") is None


@pytest.fixture
def fake_spotify(monkeypatch):
    """a three song playlist, where spotDL can't find "lost"."""
    wanted = [WantedSong(name.ljust(22, "0"), name, "Edo") for name in ("one", "lost", "two")]
    monkeypatch.setattr(music_downloads, "fetch_spotify_list", lambda kind, spotify_id: ("Sunset", wanted))
    asked = []

    def run_spotdl(spotify_id, folder):
        name = spotify_id.rstrip("0")
        asked.append(name)
        if name == "lost":
            return "searching\nLookupError: No results found for song: Edo - lost"
        make_audio(f"{folder}/{spotify_id}.mp3", "wrong title", "wrong artist", pitch_hz=200 + len(asked))
        return "Downloaded"

    monkeypatch.setattr(worker, "_run_spotdl", run_spotdl)
    return asked


@needs_ffmpeg
def test_downloading_a_playlist(client, kyle, fake_spotify):
    queued = client.post("/music/downloads", json={"url": PLAYLIST_URL}, headers=kyle)
    assert queued.status_code == 201 and queued.json()["status"] == "queued"
    assert client.post("/music/downloads", json={"url": PLAYLIST_URL}, headers=kyle).status_code == 409
    assert worker.run_next() and not worker.run_next()

    done = client.get("/music/downloads", headers=kyle).json()[0]
    assert (done["status"], done["name"], done["total"], done["added"]) == ("done", "Sunset", 3, 2)
    assert [(failure["title"], "No results" in failure["reason"]) for failure in done["failures"]] == [("lost", True)]
    songs = {song["id"]: song["title"] for song in client.get("/music/songs", headers=kyle).json()}
    playlist = client.get("/music/playlists", headers=kyle).json()[0]
    assert [songs[song_id] for song_id in playlist["song_ids"]] == ["one", "two"]

    # again only tries what's missing, onto the same playlist
    fake_spotify.clear()
    client.post("/music/downloads", json={"url": PLAYLIST_URL}, headers=kyle)
    worker.run_next()
    assert fake_spotify == ["lost"]
    assert client.get("/music/downloads", headers=kyle).json()[0]["already_had"] == 2
    assert len(client.get("/music/playlists", headers=kyle).json()) == 1


def test_a_download_that_cannot_start_says_why(client, kyle, monkeypatch):
    def refuse(kind, spotify_id):
        raise DownloadError("spotify won't show that playlist")

    monkeypatch.setattr(music_downloads, "fetch_spotify_list", refuse)
    client.post("/music/downloads", json={"url": PLAYLIST_URL}, headers=kyle)
    worker.run_next()
    failed = client.get("/music/downloads", headers=kyle).json()[0]
    assert (failed["status"], failed["error"]) == ("failed", "spotify won't show that playlist")


def test_only_spotify_links_and_your_own_downloads(client, admin_headers, kyle):
    assert client.post("/music/downloads", json={"url": "https://bandcamp.com/x"}, headers=kyle).status_code == 422
    download = client.post("/music/downloads", json={"url": PLAYLIST_URL}, headers=admin_headers).json()
    assert client.delete(f"/music/downloads/{download['id']}", headers=kyle).status_code == 403
    client.delete(f"/music/downloads/{download['id']}", headers=admin_headers)
    assert client.get("/music/downloads", headers=kyle).json()[0]["status"] == "cancelled"
    assert not worker.run_next()
