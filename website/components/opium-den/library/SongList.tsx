"use client";

import { useCallback, useState, type ReactNode } from "react";
import { formatDuration } from "@/app/admin/format";
import { songArtUrl, type MusicSong } from "@/app/opium-den/libraryApi";
import { useDenPlayer } from "@/components/opium-den/DenPlayerProvider";
import EqBars from "@/components/opium-den/EqBars";
import SetArt from "@/components/opium-den/SetArt";
import { TEXT_BUTTON_CLASS } from "./libraryUi";
import { shuffled } from "./mix";
import SongEditor from "./SongEditor";
import { useLibrary } from "./useMusicLibrary";

/** "41 songs, 3:05:12", with play and shuffle. */
export function PlayButtons({ songs, children }: { songs: MusicSong[]; children?: ReactNode }) {
  const { play } = useLibrary();
  const totalS = songs.reduce((sum, song) => sum + song.duration_s, 0);
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
      <button
        type="button"
        disabled={songs.length === 0}
        onClick={() => play(shuffled(songs))}
        className="rounded-full bg-den-accent px-6 py-3 font-semibold text-white transition active:scale-95 disabled:opacity-40"
      >
        Shuffle
      </button>
      <button
        type="button"
        disabled={songs.length === 0}
        onClick={() => play(songs)}
        className="rounded-full border border-den-ink px-6 py-3 font-semibold transition active:scale-95 disabled:opacity-40"
      >
        Play
      </button>
      <p className="font-den-mono text-[11px] uppercase text-den-muted" aria-live="polite">
        {songs.length} {songs.length === 1 ? "song" : "songs"}
        {songs.length > 0 && `, ${formatDuration(totalS)}`}
      </p>
      {children}
    </div>
  );
}

function tagSummary(song: MusicSong, tagNames: Map<number, string>): string {
  const names = song.tag_ids.flatMap((id) => tagNames.get(id) ?? []);
  return [song.energy === null ? null : `e${song.energy}`, song.vocals, song.sound, ...names].filter(Boolean).join(" · ");
}

/**
 * songs as rows: tap one to play the list from there, or its tags to edit them. "Select"
 * turns taps into picking several to tag at once.
 *
 * @param props.rowActions - extra buttons on each row, like a playlist's move and remove.
 */
export default function SongList({
  songs,
  rowActions,
}: {
  songs: MusicSong[];
  rowActions?: (song: MusicSong, index: number) => ReactNode;
}) {
  const { me, tags, play } = useLibrary();
  const player = useDenPlayer();
  const [editing, setEditing] = useState<number[] | null>(null);
  // null when not selecting
  const [selected, setSelected] = useState<Set<number> | null>(null);
  const closeEditor = useCallback(() => setEditing(null), []);
  const tagNames = new Map(tags.map((tag) => [tag.id, tag.name]));

  const onRowClick = (song: MusicSong, index: number) => {
    if (!selected) {
      play(songs, index);
      return;
    }
    const next = new Set(selected);
    if (!next.delete(song.id)) next.add(song.id);
    setSelected(next);
  };

  return (
    <div>
      <div className="sticky top-0 z-10 flex min-h-11 items-center gap-5 border-b border-den-ink bg-den-bg">
        {selected ? (
          <>
            <button
              type="button"
              disabled={selected.size === 0}
              onClick={() => setEditing([...selected])}
              className={`${TEXT_BUTTON_CLASS} py-2 text-den-accent-soft`}
            >
              Tag {selected.size}
            </button>
            <button type="button" onClick={() => setSelected(new Set(songs.map((song) => song.id)))} className={`${TEXT_BUTTON_CLASS} py-2`}>
              All {songs.length}
            </button>
            <button type="button" onClick={() => setSelected(null)} className={`${TEXT_BUTTON_CLASS} py-2`}>
              Done
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setSelected(new Set())} className={`${TEXT_BUTTON_CLASS} py-2`}>
            Select several
          </button>
        )}
      </div>

      <ul className="divide-y divide-den-line">
        {songs.map((song, index) => {
          const isLoaded = player.track?.songId === song.id;
          const isSelected = selected?.has(song.id) ?? false;
          return (
            // rows off screen don't get laid out, so thousands stay quick
            <li key={song.id} className="flex items-center gap-2 [contain-intrinsic-size:auto_4rem] [content-visibility:auto]">
              <button
                type="button"
                aria-pressed={selected ? isSelected : undefined}
                onClick={() => onRowClick(song, index)}
                className={`flex min-w-0 flex-1 items-center gap-3 py-2 text-left ${isSelected ? "bg-den-accent/15" : ""}`}
              >
                <SetArt src={songArtUrl(song, me.media_key)} className="h-12 w-12" />
                <span className="min-w-0 flex-1">
                  <span className={`flex items-center gap-2 font-medium ${isLoaded ? "text-den-accent-soft" : ""}`}>
                    {isLoaded && <EqBars active={player.playing} className="h-3 w-3 shrink-0" />}
                    <span className="truncate">{song.title}</span>
                  </span>
                  <span className="block truncate text-sm text-den-muted">{song.artist}</span>
                </span>
                <span className="hidden shrink-0 font-den-mono text-[11px] text-den-faint sm:block">{formatDuration(song.duration_s)}</span>
              </button>
              {!selected && (
                <button
                  type="button"
                  onClick={() => setEditing([song.id])}
                  aria-label={`Tags for ${song.title}`}
                  className={`${TEXT_BUTTON_CLASS} max-w-28 shrink-0 truncate px-1 py-4 text-right normal-case sm:max-w-56`}
                >
                  {tagSummary(song, tagNames) || "+ tags"}
                </button>
              )}
              {!selected && rowActions?.(song, index)}
            </li>
          );
        })}
      </ul>
      {editing && <SongEditor songIds={editing} onClose={closeEditor} />}
    </div>
  );
}
