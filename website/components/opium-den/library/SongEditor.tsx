"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ENERGY_LEVELS,
  songArtUrl,
  songAudioUrl,
  songTrack,
  SOUNDS,
  TAG_KINDS,
  VOCALS,
  type MusicSong,
  type MusicTagKind,
} from "@/app/opium-den/libraryApi";
import { DEN_INPUT_CLASS } from "@/components/opium-den/DenForm";
import { useDenPlayer } from "@/components/opium-den/DenPlayerProvider";
import { PauseIcon, PlayIcon } from "@/components/opium-den/playerIcons";
import { PlayerProgress } from "@/components/opium-den/PlayerControls";
import SetArt from "@/components/opium-den/SetArt";
import { Chip, ChipRow, NameForm, TEXT_BUTTON_CLASS } from "./libraryUi";
import { useLibrary } from "./useMusicLibrary";

export const TAG_KIND_LABELS: Record<MusicTagKind, string> = {
  genre: "Genre",
  activity: "Good for",
  listening: "Listening",
  other: "Other",
};

/** the value every song shares, or null when they differ. */
function shared<T>(songs: MusicSong[], read: (song: MusicSong) => T): T | null {
  const first = read(songs[0]);
  return songs.every((song) => read(song) === first) ? first : null;
}

/** a song's names, its file, and deleting it. */
function SongDetails({ song, onDeleted }: { song: MusicSong; onDeleted: () => void }) {
  const { me, renameSong, deleteSong } = useLibrary();
  const [names, setNames] = useState({ title: song.title, artist: song.artist, album: song.album ?? "" });
  const [confirming, setConfirming] = useState(false);
  const canDelete = me.is_admin || me.id === song.added_by_id;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    renameSong(song.id, names);
  };
  const remove = async () => {
    onDeleted();
    await deleteSong(song.id);
  };

  return (
    <details className="border-t border-den-line pt-4">
      <summary className={`${TEXT_BUTTON_CLASS} cursor-pointer`}>Names, download, delete</summary>
      <form onSubmit={submit} className="mt-3 space-y-2">
        {(["title", "artist", "album"] as const).map((field) => (
          <input
            key={field}
            aria-label={field}
            placeholder={field}
            required={field !== "album"}
            maxLength={300}
            value={names[field]}
            onChange={(event) => setNames({ ...names, [field]: event.target.value })}
            className={DEN_INPUT_CLASS}
          />
        ))}
        <div className="flex flex-wrap items-center gap-5 pt-2">
          <button type="submit" className={TEXT_BUTTON_CLASS}>
            Save names
          </button>
          <a href={songAudioUrl(song, me.media_key, true)} className={TEXT_BUTTON_CLASS}>
            Download
          </a>
          {canDelete && (
            <button type="button" onClick={confirming ? remove : () => setConfirming(true)} className={TEXT_BUTTON_CLASS}>
              {confirming ? "Really delete it?" : "Delete"}
            </button>
          )}
        </div>
        {song.source === "youtube" && (
          <p className="text-xs text-den-muted">
            This copy came from YouTube. Upload a bought one and it can take its place, tags and all.
          </p>
        )}
      </form>
    </details>
  );
}

/** adding the songs to one of your playlists, or a new one. */
function PlaylistPicker({ songIds }: { songIds: number[] }) {
  const { me, playlists, addToPlaylist, createPlaylist } = useLibrary();
  const mine = playlists.filter((playlist) => playlist.owner_id === me.id && playlist.rules === null);
  return (
    <ChipRow label="Playlists">
      {mine.map((playlist) => {
        const onIt = songIds.every((id) => playlist.song_ids.includes(id));
        return (
          <Chip key={playlist.id} on={onIt} onClick={() => !onIt && addToPlaylist(playlist.id, songIds)}>
            {playlist.name}
          </Chip>
        );
      })}
      <NameForm
        openLabel="+ new playlist"
        placeholder="playlist name"
        onSave={(name) => createPlaylist({ name, song_ids: songIds })}
      />
    </ChipRow>
  );
}

/**
 * the sheet for tagging songs: up from the bottom on a phone, where a thumb is. one song,
 * or several at once (a chip's on when they all have it). every tap saves.
 *
 * with `steps` it goes through a list one song at a time, playing each as it comes up.
 */
export default function SongEditor({
  songIds,
  steps,
  onClose,
}: {
  songIds: number[];
  steps?: { position: number; total: number; onStep: (offset: 1 | -1) => void };
  onClose: () => void;
}) {
  const { me, songsById, tags, tagSongs, addTag, notice } = useLibrary();
  const player = useDenPlayer();
  const panelRef = useRef<HTMLDivElement>(null);
  const songs = songIds.flatMap((id) => songsById.get(id) ?? []);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  if (songs.length === 0) return null;
  const only = songs.length === 1 ? songs[0] : null;
  const onlyTrack = only && songTrack(only, me.media_key);
  const isLoaded = onlyTrack !== null && player.track?.id === onlyTrack.id;

  /** a chip for one of a song's either-or values. tapping the picked one clears it. */
  const choice = <T extends string | number>(field: "energy" | "vocals" | "sound", value: T) => {
    const on = shared(songs, (song) => song[field]) === value;
    return (
      <Chip key={value} on={on} onClick={() => tagSongs(songIds, { [field]: on ? null : value })}>
        {value}
      </Chip>
    );
  };

  return (
    <div className="den-font fixed inset-0 z-[10000] flex items-end justify-center bg-black/50 sm:items-center" onClick={onClose}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={only ? `Tags for ${only.title}` : `Tags for ${songs.length} songs`}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-xl flex-col border-t border-den-ink bg-den-bg text-den-ink outline-none sm:border"
      >
        <header className="flex items-center gap-3 border-b border-den-ink p-4">
          {only && onlyTrack && (
            <button
              type="button"
              onClick={() => player.toggle(onlyTrack)}
              aria-label={isLoaded && player.playing ? "Pause" : "Play"}
              className="relative shrink-0"
            >
              <SetArt src={songArtUrl(only, me.media_key)} className="h-14 w-14" />
              <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-white">
                {isLoaded && player.playing ? <PauseIcon /> : <PlayIcon />}
              </span>
            </button>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-bold">{only ? only.title : `${songs.length} songs`}</h2>
            <p className="truncate text-sm text-den-muted">{only ? only.artist : "tags go on all of them"}</p>
          </div>
          <button type="button" onClick={onClose} className={`${TEXT_BUTTON_CLASS} p-2`}>
            Done
          </button>
        </header>

        <div className="space-y-5 overflow-y-auto p-4">
          {isLoaded && <PlayerProgress player={player} />}
          {notice && (
            <p role="alert" className="text-sm text-den-accent-soft">
              {notice}
            </p>
          )}
          <ChipRow label="Energy, low to high">{ENERGY_LEVELS.map((level) => choice("energy", level))}</ChipRow>
          <ChipRow label="Vocals">{VOCALS.map((value) => choice("vocals", value))}</ChipRow>
          <ChipRow label="Sound">{SOUNDS.map((value) => choice("sound", value))}</ChipRow>
          {TAG_KINDS.map((kind) => (
            <ChipRow key={kind} label={TAG_KIND_LABELS[kind]}>
              {tags
                .filter((tag) => tag.kind === kind)
                .map((tag) => {
                  const on = songs.every((song) => song.tag_ids.includes(tag.id));
                  return (
                    <Chip
                      key={tag.id}
                      on={on}
                      onClick={() => tagSongs(songIds, on ? { remove_tag_ids: [tag.id] } : { add_tag_ids: [tag.id] })}
                    >
                      {tag.name}
                    </Chip>
                  );
                })}
              <NameForm openLabel="+ new" placeholder="tag name" onSave={(name) => addTag(kind, name, songIds)} />
            </ChipRow>
          ))}
          <PlaylistPicker songIds={songIds} />
          {only && <SongDetails key={only.id} song={only} onDeleted={onClose} />}
        </div>

        {steps && (
          <footer className="flex items-center justify-between border-t border-den-ink p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <button type="button" disabled={steps.position === 0} onClick={() => steps.onStep(-1)} className={`${TEXT_BUTTON_CLASS} p-2`}>
              &larr; Back
            </button>
            <span className="font-den-mono text-[11px] text-den-muted">
              {steps.position + 1} of {steps.total}
            </span>
            <button
              type="button"
              onClick={() => (steps.position + 1 === steps.total ? onClose() : steps.onStep(1))}
              className="rounded-full bg-den-ink px-6 py-3 font-semibold text-den-bg transition active:scale-95"
            >
              {steps.position + 1 === steps.total ? "Finish" : "Next"}
            </button>
          </footer>
        )}
      </div>
    </div>
  );
}
