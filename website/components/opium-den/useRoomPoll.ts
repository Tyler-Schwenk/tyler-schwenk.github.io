"use client";

import { useCallback } from "react";
import { usePoll } from "@/lib/usePoll";

/** what useRoomPoll hands back. */
export type RoomPoll<T> = {
  /** the latest answer for this room, null until it's in (and while there's no room). */
  data: T | null;
  /** what last went wrong, null when the last fetch worked. */
  error: string | null;
  /** patches this room's data locally, like adding a message you just sent. */
  setData: (update: (current: T | null) => T | null) => void;
};

/** an answer, tagged with the room it's for. */
type Tagged<T> = { room: string; value: T };

/**
 * usePoll for something that belongs to one live room (its chat, its trace, who's in
 * it). it starts over when the room changes, and never hands back the last room's answer
 * for the new one.
 *
 * @param {(room: string) => Promise<T>} fetcher - gets the data for a room.
 * @param {string | null} room - the room's name, null for none (nothing's fetched).
 * @param {number} intervalMs - time between fetches.
 * @returns {RoomPoll<T>} the room's data, the last error, and a way to patch the data.
 */
export function useRoomPoll<T>(fetcher: (room: string) => Promise<T>, room: string | null, intervalMs: number): RoomPoll<T> {
  const fetchTagged = useCallback(async (): Promise<Tagged<T> | null> => {
    if (room === null) return null;
    return { room, value: await fetcher(room) };
  }, [fetcher, room]);
  const poll = usePoll(fetchTagged, intervalMs, { restartKey: room });
  const current = poll.data !== null && poll.data.room === room ? poll.data.value : null;
  const { setData: setTagged } = poll;

  const setData = useCallback(
    (update: (data: T | null) => T | null) => {
      setTagged((tagged) => {
        if (room === null) return tagged;
        const next = update(tagged !== null && tagged.room === room ? tagged.value : null);
        return next === null ? null : { room, value: next };
      });
    },
    [room, setTagged]
  );

  return { data: current, error: room === null ? null : poll.error, setData };
}
