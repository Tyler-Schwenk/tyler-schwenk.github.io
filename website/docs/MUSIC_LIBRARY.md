# Music Library

`/opium-den/library`: our own music, on fart-pi, to tag, mix and stream. Made for a phone
first. The files, downloads and backups are in `pi/docs/services/music-library.md`, the
endpoints in `pi/docs/api.md#music-library`.

## Logging in

Everything's behind a login and the page is kept out of search engines. Tyler uses the
admin login (shared with `/admin`), everyone else a library login Tyler made (`musicToken` in
localStorage). `<audio>` and `<img>` can't send a login, so their urls carry the member's own
key, from `GET /music/me`.

## Tags

Each song has an energy (1 to 5), vocal or instrumental, electronic or acoustic, and any
number of tags in four groups: genre, good for, listening and other. Anyone can add tags, and
everyone shares the same ones. Deleting a tag is Tyler's, in Settings. The `dj` tag marks
songs for the rekordbox stick.

"Needs tags" on the Songs tab finds songs missing energy, vocals or sound, and "Tag them one
by one" plays through them with the tag sheet open. "Select several" tags a bunch at once.

## Tabs

- **Mix**: tap what you're in the mood for and the list follows. Picks in one group widen it
  (biking or workout) and each group narrows it (biking, and energy 4 or 5). A song that isn't
  tagged for a group you've picked from is left out. Save it as a mix, which keeps the picks,
  so songs tagged later turn up in it, or as a playlist, which keeps the songs. Saved
  mixes, everyone's, are at the top.
- **Songs**: everything, with search and sorting.
- **Playlists**: everyone's. You can only change your own.
- **Add**: Spotify links and file uploads. Zips are opened in the browser, since Cloudflare
  turns away uploads over 100 MB, so that limit is per song. A song
  we've got asks whether to use the new file or keep both.
- **Settings**: your password, and for Tyler the logins and tags.

The whole library is loaded once and filtered in the browser (`mix.ts`), so it keeps up with
every tap.

## Playing

Songs play through the site-wide player, as a queue that moves on by itself, with next and
previous on the lock screen. See Player in `OPIUM_DEN.md`.

## Files

| File | Purpose |
|------|---------|
| `website/app/opium-den/library/page.tsx` | The page and its metadata |
| `website/app/opium-den/libraryApi.ts` | Types, paths and urls for `/music` |
| `website/components/opium-den/library/MusicLibrary.tsx` | The page: login, now playing, tabs |
| `website/components/opium-den/library/useMusicLibrary.ts` | Loads the library and changes it |
| `website/components/opium-den/library/LibraryTabs.tsx` | The Mix, Songs and Playlists tabs |
| `website/components/opium-den/library/AddTab.tsx` | The Add tab |
| `website/components/opium-den/library/SettingsTab.tsx` | The Settings tab |
| `website/components/opium-den/library/SongList.tsx` | A list of songs, with play, shuffle and selecting several |
| `website/components/opium-den/library/SongEditor.tsx` | The tag sheet for one song or many |
| `website/components/opium-den/library/mix.ts` | Which songs a mix or search gets (tested in `mix.test.ts`) |
| `website/components/opium-den/library/uploads.ts` | Opening zips and sending songs up |
| `website/components/opium-den/library/libraryUi.tsx` | Chips, text buttons and one-line forms |
| `website/components/opium-den/library/LibraryLink.tsx` | The den's link to the library |
