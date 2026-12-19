import { TAG_KINDS, type MixRules, type MusicSong, type MusicTag, type SongTagging } from "@/app/opium-den/libraryApi";

/** working out which songs a mix or a search gets, in the browser so it keeps up with every tap. */

export const EMPTY_RULES: MixRules = { energy: [], vocals: [], sound: [], tag_ids: [] };

export function isEmptyMix(rules: MixRules): boolean {
  return Object.values(rules).every((picks) => picks.length === 0);
}

/** adds a pick, or takes it off if it's there. */
export function toggled<T>(picks: T[], pick: T): T[] {
  return picks.includes(pick) ? picks.filter((other) => other !== pick) : [...picks, pick];
}

function picksAllow<T>(picks: T[], value: T | null): boolean {
  return picks.length === 0 || (value !== null && picks.includes(value));
}

/**
 * the songs a mix plays. picks in one group widen it (biking or workout), and each group
 * narrows it (biking, and energy 4 or 5). a song that hasn't been tagged for a group with
 * picks doesn't match.
 */
export function songsInMix(songs: MusicSong[], rules: MixRules, tags: MusicTag[]): MusicSong[] {
  const tagGroups = TAG_KINDS.map((kind) =>
    tags.filter((tag) => tag.kind === kind && rules.tag_ids.includes(tag.id)).map((tag) => tag.id)
  ).filter((group) => group.length > 0);
  return songs.filter(
    (song) =>
      picksAllow(rules.energy, song.energy) &&
      picksAllow(rules.vocals, song.vocals) &&
      picksAllow(rules.sound, song.sound) &&
      tagGroups.every((group) => group.some((id) => song.tag_ids.includes(id)))
  );
}

/** still missing one of the three every song should have. */
export function needsTagging(song: MusicSong): boolean {
  return song.energy === null || song.vocals === null || song.sound === null;
}

function plain(text: string): string {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
}

/** songs whose title, artist or album have every word typed, accents or not. */
export function searchSongs(songs: MusicSong[], query: string): MusicSong[] {
  const typed = plain(query).split(/\s+/).filter(Boolean);
  if (typed.length === 0) return songs;
  return songs.filter((song) => {
    const text = plain(`${song.title} ${song.artist} ${song.album ?? ""}`);
    return typed.every((word) => text.includes(word));
  });
}

/** a song as it'll be once it's tagged, to show before the pi answers. */
export function withTagging(song: MusicSong, change: SongTagging): MusicSong {
  const { add_tag_ids: added = [], remove_tag_ids: removed = [], ...fields } = change;
  const kept = song.tag_ids.filter((id) => !removed.includes(id));
  return { ...song, ...fields, tag_ids: [...new Set([...kept, ...added])] };
}

export function shuffled<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
