import type { PlayerTrack } from "@/app/opium-den/djApi";
import { API_BASE } from "@/lib/api";

/** types, paths and urls for the backend's /music endpoints (pi/docs/api.md#music-library). */

export const LIBRARY_PATH = "/opium-den/library";
export const MUSIC_LOGIN_PATH = "/music/login";
/** where a library member's login is kept. tyler uses the admin one. */
export const MUSIC_TOKEN_STORAGE_KEY = "musicToken";

/** cloudflare turns away bigger requests than this before they reach the pi. */
export const MAX_UPLOAD_BYTES = 100_000_000;

export type MusicMember = {
  id: number;
  name: string;
  username: string;
  is_admin: boolean;
  is_active: boolean;
};

/** media_key goes in audio and art urls, which can't send a login. */
export type MusicMe = MusicMember & { media_key: string };

export const TAG_KINDS = ["genre", "activity", "listening", "other"] as const;
export type MusicTagKind = (typeof TAG_KINDS)[number];
export type MusicTag = { id: number; kind: MusicTagKind; name: string };

export const ENERGY_LEVELS = [1, 2, 3, 4, 5] as const;
export const VOCALS = ["vocal", "instrumental"] as const;
export const SOUNDS = ["electronic", "acoustic"] as const;
export type MusicVocals = (typeof VOCALS)[number];
export type MusicSound = (typeof SOUNDS)[number];

export type MusicSong = {
  id: number;
  title: string;
  artist: string;
  album: string | null;
  duration_s: number;
  size_bytes: number;
  /** "youtube" ones are downloads, worth replacing with a bought copy. */
  source: string;
  art_version: number | null;
  /** 1 to 5. null on these three means nobody's said yet. */
  energy: number | null;
  vocals: MusicVocals | null;
  sound: MusicSound | null;
  tag_ids: number[];
  added_by_id: number;
  added_at: string;
};

/** what a mix plays: a song needs one of the picks in every group that has any. */
export type MixRules = {
  energy: number[];
  vocals: MusicVocals[];
  sound: MusicSound[];
  tag_ids: number[];
};

/** a playlist, or a saved mix when it has rules. */
export type MusicPlaylist = {
  id: number;
  name: string;
  owner_id: number;
  owner: MusicMember;
  rules: MixRules | null;
  song_ids: number[];
};

/** fields left out stay as they are; null clears one. */
export type SongTagging = {
  energy?: number | null;
  vocals?: MusicVocals | null;
  sound?: MusicSound | null;
  add_tag_ids?: number[];
  remove_tag_ids?: number[];
};

export type MusicDownload = {
  id: number;
  member: MusicMember;
  url: string;
  name: string | null;
  status: "queued" | "running" | "done" | "failed" | "cancelled";
  total: number;
  added: number;
  already_had: number;
  failures: { title: string; artist: string; reason: string }[];
  error: string | null;
};

export function songAudioUrl(song: MusicSong, mediaKey: string, download = false): string {
  // the size changes when the file's replaced, so the browser doesn't play its old copy
  const params = new URLSearchParams({ key: mediaKey, v: String(song.size_bytes) });
  if (download) params.set("download", "true");
  return `${API_BASE}/music/songs/${song.id}/audio?${params}`;
}

export function songArtUrl(song: MusicSong, mediaKey: string): string | null {
  if (song.art_version === null) return null;
  return `${API_BASE}/music/songs/${song.id}/art?${new URLSearchParams({ key: mediaKey, v: String(song.art_version) })}`;
}

export function songTrack(song: MusicSong, mediaKey: string): PlayerTrack {
  return {
    id: `song-${song.id}`,
    songId: song.id,
    title: song.title,
    subtitle: song.artist,
    src: songAudioUrl(song, mediaKey),
    live: false,
    liveRoom: null,
    liveStartedMs: null,
    href: LIBRARY_PATH,
    artSrc: songArtUrl(song, mediaKey),
  };
}
