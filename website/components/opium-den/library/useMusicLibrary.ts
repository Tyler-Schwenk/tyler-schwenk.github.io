"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { adminRequest, errorMessage, jsonBody, type AdminFetch } from "@/app/admin/adminApi";
import {
  songTrack,
  type MixRules,
  type MusicMe,
  type MusicPlaylist,
  type MusicSong,
  type MusicTag,
  type MusicTagKind,
  type SongTagging,
} from "@/app/opium-den/libraryApi";
import { useDenPlayer } from "@/components/opium-den/DenPlayerProvider";
import { withTagging } from "./mix";

/** what useMusicLibrary hands back. the actions show what went wrong in `notice` themselves. */
export type MusicLibrary = {
  me: MusicMe;
  songs: MusicSong[];
  tags: MusicTag[];
  playlists: MusicPlaylist[];
  songsById: Map<number, MusicSong>;
  request: AdminFetch;
  notice: string | null;
  setNotice: (notice: string | null) => void;
  /** gets the songs, tags and playlists again. */
  reload: () => Promise<void>;
  play: (songs: MusicSong[], startIndex?: number) => void;
  tagSongs: (songIds: number[], change: SongTagging) => Promise<void>;
  renameSong: (songId: number, names: { title: string; artist: string; album: string }) => Promise<void>;
  deleteSong: (songId: number) => Promise<void>;
  /** makes a tag (or finds it) and puts it on these songs. */
  addTag: (kind: MusicTagKind, name: string, songIds: number[]) => Promise<void>;
  deleteTag: (tagId: number) => Promise<void>;
  createPlaylist: (playlist: { name: string; song_ids?: number[]; rules?: MixRules }) => Promise<void>;
  updatePlaylist: (playlistId: number, change: { name?: string; song_ids?: number[]; rules?: MixRules }) => Promise<void>;
  addToPlaylist: (playlistId: number, songIds: number[]) => Promise<void>;
  deletePlaylist: (playlistId: number) => Promise<void>;
};

type LibraryData = { me: MusicMe; songs: MusicSong[]; tags: MusicTag[]; playlists: MusicPlaylist[] };

async function loadLibrary(request: AdminFetch): Promise<LibraryData> {
  const get = async <T,>(path: string) => (await adminRequest<T>(request, path, "couldn't load the library")) as T;
  // first on its own: it makes tyler's member row the first time
  const me = await get<MusicMe>("/music/me");
  const [songs, tags, playlists] = await Promise.all([
    get<MusicSong[]>("/music/songs"),
    get<MusicTag[]>("/music/tags"),
    get<MusicPlaylist[]>("/music/playlists"),
  ]);
  return { me, songs, tags, playlists };
}

/**
 * the whole library in memory, with everything you can do to it.
 *
 * @returns the library (null until it's loaded) and why loading failed, if it did.
 */
export function useMusicLibrary(request: AdminFetch): { library: MusicLibrary | null; loadError: string | null } {
  const [data, setData] = useState<LibraryData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { playQueue } = useDenPlayer();

  const reload = useCallback(async () => {
    try {
      setData(await loadLibrary(request));
      setLoadError(null);
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, [request]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload();
  }, [reload]);

  const library = useMemo<MusicLibrary | null>(() => {
    if (!data) return null;

    const patch = (update: (current: LibraryData) => Partial<LibraryData>) =>
      setData((current) => current && { ...current, ...update(current) });

    /** runs something, and shows what went wrong if it fails. */
    const attempt = async (action: () => Promise<void>) => {
      setNotice(null);
      try {
        await action();
      } catch (err) {
        await reload();
        setNotice(errorMessage(err));
      }
    };
    const send = async <T,>(method: string, path: string, failure: string, body?: unknown) =>
      (await adminRequest<T>(request, path, failure, body === undefined ? { method } : jsonBody(method, body))) as T;

    const keepSongs = (changed: MusicSong[]) => {
      const byId = new Map(changed.map((song) => [song.id, song]));
      patch((current) => ({ songs: current.songs.map((song) => byId.get(song.id) ?? song) }));
    };
    const keepPlaylist = (saved: MusicPlaylist) =>
      patch((current) => ({
        playlists: [...current.playlists.filter((playlist) => playlist.id !== saved.id), saved].sort((a, b) =>
          a.name.localeCompare(b.name)
        ),
      }));

    const tagSongs = (songIds: number[], change: SongTagging) =>
      attempt(async () => {
        const tagged = new Set(songIds);
        patch((current) => ({ songs: current.songs.map((song) => (tagged.has(song.id) ? withTagging(song, change) : song)) }));
        keepSongs(await send<MusicSong[]>("PATCH", "/music/songs", "couldn't save the tags", { song_ids: songIds, ...change }));
      });

    return {
      ...data,
      songsById: new Map(data.songs.map((song) => [song.id, song])),
      request,
      notice,
      setNotice,
      reload,
      play: (songs, startIndex = 0) => {
        if (songs.length > 0) playQueue(songs.map((song) => songTrack(song, data.me.media_key)), startIndex);
      },
      tagSongs,
      renameSong: (songId, names) =>
        attempt(async () => keepSongs([await send<MusicSong>("PATCH", `/music/songs/${songId}`, "couldn't rename it", names)])),
      deleteSong: (songId) =>
        attempt(async () => {
          await send("DELETE", `/music/songs/${songId}`, "couldn't delete it");
          await reload();
        }),
      addTag: (kind, name, songIds) =>
        attempt(async () => {
          const tag = await send<MusicTag>("POST", "/music/tags", "couldn't add the tag", { kind, name });
          patch((current) => ({ tags: [...current.tags.filter((other) => other.id !== tag.id), tag] }));
          if (songIds.length > 0) await tagSongs(songIds, { add_tag_ids: [tag.id] });
        }),
      deleteTag: (tagId) =>
        attempt(async () => {
          await send("DELETE", `/music/tags/${tagId}`, "couldn't delete the tag");
          await reload();
        }),
      createPlaylist: (playlist) =>
        attempt(async () => keepPlaylist(await send<MusicPlaylist>("POST", "/music/playlists", "couldn't save it", playlist))),
      updatePlaylist: (playlistId, change) =>
        attempt(async () =>
          keepPlaylist(await send<MusicPlaylist>("PATCH", `/music/playlists/${playlistId}`, "couldn't change it", change))
        ),
      addToPlaylist: (playlistId, songIds) =>
        attempt(async () =>
          keepPlaylist(
            await send<MusicPlaylist>("POST", `/music/playlists/${playlistId}/songs`, "couldn't add to it", { song_ids: songIds })
          )
        ),
      deletePlaylist: (playlistId) =>
        attempt(async () => {
          await send("DELETE", `/music/playlists/${playlistId}`, "couldn't delete it");
          patch((current) => ({ playlists: current.playlists.filter((playlist) => playlist.id !== playlistId) }));
        }),
    };
  }, [data, notice, request, reload, playQueue]);

  return { library, loadError };
}

export const MusicLibraryContext = createContext<MusicLibrary | null>(null);

/** the loaded library, inside MusicLibraryContext. */
export function useLibrary(): MusicLibrary {
  const library = useContext(MusicLibraryContext);
  if (!library) throw new Error("useLibrary needs MusicLibraryContext -- render it inside MusicLibrary");
  return library;
}
