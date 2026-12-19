# Music Library

Our own replacement for Spotify: every song lives on fart-pi's SSD, and Tyler and a few
trusted people tag, mix and stream them at `/opium-den/library`. It's part of the website
backend, not a service of its own. The page is in `website/docs/MUSIC_LIBRARY.md`, the
endpoints in `pi/docs/api.md#music-library`.

## Where things are

`/mnt/ssd/music` on fart-pi, `/app/music` in the container (`MUSIC_DIR`):

```
songs/<artist>/<title>.<ext>   the library itself
art/<song id>.jpg              covers, pulled out of the songs
incoming/                      files on their way in, emptied when the backend starts
```

Songs, tags, playlists and logins are in the backend's database. The files carry their own
title, artist and album, so `songs/` makes sense to any other player, but energy, tags and
playlists are only in the database. Don't rename or move files by hand, the database has
their paths.

Mp3, flac, aac, ogg and opus are kept as they are. Wav, aiff and alac are turned into flac.

Both nightly backups cover it: displaytop's copy (`peer-watch.md`) and the encrypted one on
mattbot (`offsite-backup.md`).

## People

Tyler uses the admin login. Everyone else gets a username and password that Tyler makes in the
page's Settings tab and sends them. There's no sign-up and no reset email: Tyler sets a new
password there, or turns a login off, which also kills their audio links.

## Getting songs in

- **Spotify links**, in the Add tab. A public playlist, album or song. The worker
  (`app/music_downloads.py`) takes the queue one song at a time: the list comes from Spotify's
  public pages, songs we have are skipped, and spotDL finds the rest on YouTube (320k mp3). A
  playlist link makes a playlist, and pasting it again adds what's new. A restart picks up
  where it was. YouTube matches are sometimes the wrong version, so give new songs a listen.
- **Files**, in the Add tab. Bandcamp downloads and so on, zips included.
- **A whole folder**, over ssh. Copy it to `/mnt/ssd/music/import`, then:

  ```bash
  docker exec website-backend-api python scripts/import_music.py /app/music/import
  ```

  Add `--source youtube` if that's where they're from. It copies, so delete the import folder
  after.

A song counts as one we've got if it's the same file, the same Spotify track, or the artist
and title match ("Original Mix" and features ignored, other mixes not).

## Rekordbox

Rekordbox stays separate. Tag songs `dj` in the library, then on the DJ laptop, from the repo
root:

```bash
python pi/scripts/pull_dj_songs.py
```

It fills `~/Music/dj-library` with a folder per playlist of Tyler's, the `dj` songs inside as
`001 - Artist - Title` in the playlist's order, and `Not on a playlist` for the rest. A song on two playlists is in both
folders. It only copies what isn't there yet, and never deletes or overwrites, so cues are safe;
it lists songs that have left a playlist. Then make a playlist in rekordbox for each folder, drag
the folder's songs onto it, and export the playlists to the stick.

## When downloads stop working

YouTube changes and breaks yt-dlp now and then. The download says five songs in a row failed.
Rebuild the image to get the newest yt-dlp, then paste the link again:

```bash
cd ~/tyler-schwenk.github.io/pi/services/website-backend
docker compose build --no-cache && docker compose up -d
```

If that isn't enough, bump `spotdl==` in the `Dockerfile` first. The reasons are in
`docker logs website-backend-api`, on lines starting `music:`.
