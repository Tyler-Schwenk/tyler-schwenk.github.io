"use client";

import { useCallback, useState } from "react";
import {
  ENERGY_LEVELS,
  SOUNDS,
  TAG_KINDS,
  VOCALS,
  type MixRules,
  type MusicPlaylist,
  type MusicSong,
} from "@/app/opium-den/libraryApi";
import { DEN_INPUT_CLASS } from "@/components/opium-den/DenForm";
import { Chip, ChipRow, NameForm, TEXT_BUTTON_CLASS } from "./libraryUi";
import { EMPTY_RULES, isEmptyMix, needsTagging, searchSongs, songsInMix, toggled } from "./mix";
import SongEditor, { TAG_KIND_LABELS } from "./SongEditor";
import SongList, { PlayButtons } from "./SongList";
import { useLibrary } from "./useMusicLibrary";

/** picking a mood: tap what you want, and the songs that fit are there to play. */
export function MixTab() {
  const { me, songs, tags, playlists, createPlaylist, deletePlaylist, updatePlaylist } = useLibrary();
  const [rules, setRules] = useState<MixRules>(EMPTY_RULES);
  const [openMixId, setOpenMixId] = useState<number | null>(null);
  const mixes = playlists.filter((playlist) => playlist.rules !== null);
  const openMix = mixes.find((mix) => mix.id === openMixId);
  const found = songsInMix(songs, rules, tags);

  const pick = <K extends keyof MixRules>(group: K, value: MixRules[K][number]) =>
    setRules({ ...rules, [group]: toggled(rules[group] as (typeof value)[], value) });
  const clear = () => {
    setRules(EMPTY_RULES);
    setOpenMixId(null);
  };
  const openSaved = (mix: MusicPlaylist) => {
    setRules(mix.rules ?? EMPTY_RULES);
    setOpenMixId(mix.id);
  };

  return (
    <div className="space-y-6">
      {mixes.length > 0 && (
        <ChipRow label="Saved mixes">
          {mixes.map((mix) => (
            <Chip key={mix.id} on={mix.id === openMixId} onClick={() => (mix.id === openMixId ? clear() : openSaved(mix))}>
              {mix.name}
              {mix.owner_id !== me.id && <span className="opacity-60"> ({mix.owner.name})</span>}
            </Chip>
          ))}
        </ChipRow>
      )}
      <ChipRow label="Energy, low to high">
        {ENERGY_LEVELS.map((level) => (
          <Chip key={level} on={rules.energy.includes(level)} onClick={() => pick("energy", level)}>
            {level}
          </Chip>
        ))}
      </ChipRow>
      <div className="flex flex-wrap gap-x-10 gap-y-6">
        <ChipRow label="Vocals">
          {VOCALS.map((value) => (
            <Chip key={value} on={rules.vocals.includes(value)} onClick={() => pick("vocals", value)}>
              {value}
            </Chip>
          ))}
        </ChipRow>
        <ChipRow label="Sound">
          {SOUNDS.map((value) => (
            <Chip key={value} on={rules.sound.includes(value)} onClick={() => pick("sound", value)}>
              {value}
            </Chip>
          ))}
        </ChipRow>
      </div>
      {TAG_KINDS.map((kind) => {
        const ofKind = tags.filter((tag) => tag.kind === kind);
        if (ofKind.length === 0) return null;
        return (
          <ChipRow key={kind} label={TAG_KIND_LABELS[kind]}>
            {ofKind.map((tag) => (
              <Chip key={tag.id} on={rules.tag_ids.includes(tag.id)} onClick={() => pick("tag_ids", tag.id)}>
                {tag.name}
              </Chip>
            ))}
          </ChipRow>
        );
      })}

      <div className="border-t border-den-ink pt-5">
        <PlayButtons songs={found} />
        {!isEmptyMix(rules) && (
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
            <button type="button" onClick={clear} className={`${TEXT_BUTTON_CLASS} min-h-10 px-1`}>
              Clear
            </button>
            {openMix?.owner_id === me.id && (
              <>
                <button type="button" onClick={() => updatePlaylist(openMix.id, { rules })} className={`${TEXT_BUTTON_CLASS} min-h-10 px-1`}>
                  Update {openMix.name}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deletePlaylist(openMix.id);
                    clear();
                  }}
                  className={`${TEXT_BUTTON_CLASS} min-h-10 px-1`}
                >
                  Delete mix
                </button>
              </>
            )}
            <NameForm openLabel="Save as mix" placeholder="mix name" onSave={(name) => createPlaylist({ name, rules })} />
            <NameForm
              openLabel="Save as playlist"
              placeholder="playlist name"
              onSave={(name) => createPlaylist({ name, song_ids: found.map((song) => song.id) })}
            />
          </div>
        )}
      </div>
      <SongList songs={found} />
    </div>
  );
}

const SORTS = {
  newest: (a: MusicSong, b: MusicSong) => b.id - a.id,
  title: (a: MusicSong, b: MusicSong) => a.title.localeCompare(b.title),
  artist: (a: MusicSong, b: MusicSong) => a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title),
};
type Sort = keyof typeof SORTS;

/** every song, with search, sorting, and going through the untagged ones. */
export function SongsTab() {
  const { songs, songsById, play } = useLibrary();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("newest");
  const [untaggedOnly, setUntaggedOnly] = useState(false);
  // the list as it was when it started, since songs stop being untagged along the way
  const [walk, setWalk] = useState<{ ids: number[]; position: number } | null>(null);
  const endWalk = useCallback(() => setWalk(null), []);

  const untagged = songs.filter(needsTagging);
  const shown = searchSongs(untaggedOnly ? untagged : songs, query).sort(SORTS[sort]);

  const stepTo = (ids: number[], position: number) => {
    setWalk({ ids, position });
    const song = songsById.get(ids[position]);
    if (song) play([song]);
  };

  return (
    <div className="space-y-5">
      <input
        type="search"
        aria-label="Search songs"
        placeholder="search title, artist or album"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        className={DEN_INPUT_CLASS}
      />
      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(SORTS) as Sort[]).map((name) => (
          <Chip key={name} on={sort === name} onClick={() => setSort(name)}>
            {name}
          </Chip>
        ))}
        {untagged.length > 0 && (
          <Chip on={untaggedOnly} onClick={() => setUntaggedOnly(!untaggedOnly)}>
            needs tags ({untagged.length})
          </Chip>
        )}
      </div>
      <PlayButtons songs={shown}>
        {untaggedOnly && shown.length > 0 && (
          <button type="button" onClick={() => stepTo(shown.map((song) => song.id), 0)} className={`${TEXT_BUTTON_CLASS} min-h-10`}>
            Tag them one by one &rarr;
          </button>
        )}
      </PlayButtons>
      <SongList songs={shown} />
      {walk && (
        <SongEditor
          songIds={[walk.ids[walk.position]]}
          steps={{
            position: walk.position,
            total: walk.ids.length,
            onStep: (offset) => stepTo(walk.ids, walk.position + offset),
          }}
          onClose={endWalk}
        />
      )}
    </div>
  );
}

/** one playlist, open. yours can be renamed, reordered and deleted. */
function OpenPlaylist({ playlist, onBack }: { playlist: MusicPlaylist; onBack: () => void }) {
  const { me, songsById, updatePlaylist, deletePlaylist, createPlaylist } = useLibrary();
  const [confirming, setConfirming] = useState(false);
  const songs = playlist.song_ids.flatMap((id) => songsById.get(id) ?? []);
  const isMine = playlist.owner_id === me.id;

  const setSongs = (song_ids: number[]) => updatePlaylist(playlist.id, { song_ids });
  const moveUp = (index: number) => {
    const ids = [...playlist.song_ids];
    [ids[index - 1], ids[index]] = [ids[index], ids[index - 1]];
    setSongs(ids);
  };

  return (
    <div className="space-y-5">
      <button type="button" onClick={onBack} className={TEXT_BUTTON_CLASS}>
        &larr; All playlists
      </button>
      <div>
        <h2 className="text-3xl font-extrabold tracking-[-0.04em]">{playlist.name}</h2>
        {!isMine && <p className="text-sm text-den-muted">by {playlist.owner.name}</p>}
      </div>
      <PlayButtons songs={songs} />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {isMine ? (
          <>
            <NameForm
              openLabel="Rename"
              placeholder="playlist name"
              initial={playlist.name}
              onSave={(name) => updatePlaylist(playlist.id, { name })}
            />
            <button
              type="button"
              onClick={() => {
                if (!confirming) {
                  setConfirming(true);
                  return;
                }
                deletePlaylist(playlist.id);
                onBack();
              }}
              className={`${TEXT_BUTTON_CLASS} min-h-10 px-1`}
            >
              {confirming ? "Really delete it? (songs stay)" : "Delete"}
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => createPlaylist({ name: playlist.name, song_ids: playlist.song_ids })}
            className={`${TEXT_BUTTON_CLASS} min-h-10 px-1`}
          >
            Make my own copy
          </button>
        )}
      </div>
      <SongList
        songs={songs}
        rowActions={
          isMine
            ? (song, index) => (
                <span className="flex shrink-0">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => moveUp(playlist.song_ids.indexOf(song.id))}
                    aria-label={`Move ${song.title} up`}
                    className={`${TEXT_BUTTON_CLASS} p-2 text-base`}
                  >
                    &uarr;
                  </button>
                  <button
                    type="button"
                    onClick={() => setSongs(playlist.song_ids.filter((id) => id !== song.id))}
                    aria-label={`Take ${song.title} off ${playlist.name}`}
                    className={`${TEXT_BUTTON_CLASS} p-2 text-base`}
                  >
                    &times;
                  </button>
                </span>
              )
            : undefined
        }
      />
    </div>
  );
}

/** everyone's playlists, yours first. */
export function PlaylistsTab() {
  const { me, playlists, createPlaylist } = useLibrary();
  const [openId, setOpenId] = useState<number | null>(null);
  const fixed = playlists.filter((playlist) => playlist.rules === null);
  const ordered = [...fixed.filter((playlist) => playlist.owner_id === me.id), ...fixed.filter((playlist) => playlist.owner_id !== me.id)];
  const open = fixed.find((playlist) => playlist.id === openId);

  if (open) return <OpenPlaylist key={open.id} playlist={open} onBack={() => setOpenId(null)} />;
  return (
    <div>
      <NameForm openLabel="+ new playlist" placeholder="playlist name" onSave={(name) => createPlaylist({ name })} />
      <ul className="mt-3 divide-y divide-den-line border-t border-den-ink">
        {ordered.map((playlist) => (
          <li key={playlist.id}>
            <button
              type="button"
              onClick={() => setOpenId(playlist.id)}
              className="group flex w-full items-baseline justify-between gap-4 py-4 text-left"
            >
              <span className="truncate text-lg font-semibold transition-colors group-hover:text-den-accent-soft">{playlist.name}</span>
              <span className="shrink-0 font-den-mono text-[11px] uppercase text-den-muted">
                {playlist.owner_id !== me.id && `${playlist.owner.name} · `}
                {playlist.song_ids.length} songs
              </span>
            </button>
          </li>
        ))}
      </ul>
      {ordered.length === 0 && <p className="mt-4 text-sm text-den-muted">No playlists yet. Make one here, or paste a Spotify playlist in Add.</p>}
    </div>
  );
}
