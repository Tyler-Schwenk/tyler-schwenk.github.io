import { describe, expect, it } from "vitest";
import type { MusicSong, MusicTag } from "@/app/opium-den/libraryApi";
import { EMPTY_RULES, needsTagging, searchSongs, shuffled, songsInMix, toggled, withTagging } from "./mix";

const TAGS: MusicTag[] = [
  { id: 1, kind: "activity", name: "biking" },
  { id: 2, kind: "activity", name: "workout" },
  { id: 3, kind: "genre", name: "house" },
];

function song(id: number, fields: Partial<MusicSong> = {}): MusicSong {
  return {
    id, title: `song ${id}`, artist: "Edo", album: null, duration_s: 60, size_bytes: 1, source: "upload", art_version: null,
    energy: null, vocals: null, sound: null, tag_ids: [], added_by_id: 1, added_at: "2026-12-19T00:00:00", ...fields,
  };
}

const ids = (songs: MusicSong[]) => songs.map((found) => found.id);

describe("songsInMix", () => {
  const songs = [
    song(1, { energy: 5, tag_ids: [1, 3] }),
    song(2, { energy: 4, tag_ids: [2] }),
    song(3, { energy: 1, vocals: "instrumental", tag_ids: [1] }),
    song(4),
  ];

  it("plays everything with nothing picked", () => {
    expect(ids(songsInMix(songs, EMPTY_RULES, TAGS))).toEqual([1, 2, 3, 4]);
  });

  it("widens within a group and narrows across groups", () => {
    expect(ids(songsInMix(songs, { ...EMPTY_RULES, tag_ids: [1, 2] }, TAGS))).toEqual([1, 2, 3]);
    expect(ids(songsInMix(songs, { ...EMPTY_RULES, tag_ids: [1, 2], energy: [4, 5] }, TAGS))).toEqual([1, 2]);
    expect(ids(songsInMix(songs, { ...EMPTY_RULES, tag_ids: [1, 3] }, TAGS))).toEqual([1]);
  });

  it("leaves out songs that haven't been tagged for a picked group", () => {
    expect(ids(songsInMix(songs, { ...EMPTY_RULES, vocals: ["instrumental", "vocal"] }, TAGS))).toEqual([3]);
  });
});

describe("the rest", () => {
  it("searches every word across the names, ignoring accents and case", () => {
    const songs = [song(1, { title: "Angola", artist: "Cesária Évora" }), song(2, { title: "Angola" })];
    expect(ids(searchSongs(songs, "angola evora"))).toEqual([1]);
    expect(ids(searchSongs(songs, "  "))).toEqual([1, 2]);
  });

  it("tags a song without touching what wasn't sent", () => {
    const tagged = withTagging(song(1, { energy: 3, tag_ids: [1] }), { vocals: "vocal", add_tag_ids: [1, 2], remove_tag_ids: [1] });
    expect(tagged).toMatchObject({ energy: 3, vocals: "vocal", tag_ids: [1, 2] });
  });

  it("knows what still needs tagging", () => {
    expect(needsTagging(song(1, { energy: 3, vocals: "vocal" }))).toBe(true);
    expect(needsTagging(song(1, { energy: 3, vocals: "vocal", sound: "acoustic" }))).toBe(false);
  });

  it("toggles and shuffles without losing anything", () => {
    expect(toggled([1, 2], 2)).toEqual([1]);
    expect(toggled([1], 2)).toEqual([1, 2]);
    expect(shuffled([1, 2, 3, 4]).sort()).toEqual([1, 2, 3, 4]);
  });
});
