"use client";

import { useEffect, useState } from "react";
import { ChatNameTakenError, checkInDjRoom, leaveDjRoom, type DjRoomLook, type DjRoomPerson } from "@/app/opium-den/djApi";
import { chatOwnerKey } from "@/components/opium-den/useDjChat";

// the pi drops anyone it hasn't heard from in 40 s, so this leaves room for a missed one
const CHECK_IN_INTERVAL_MS = 15000;

/** what useDjRoom hands back. */
export type DjRoomPresence = {
  /** everyone in the room, you included, in the order they came in. null while you're not in, and until the first check-in. */
  people: DjRoomPerson[] | null;
  /** why the last check-in failed, null when it worked. */
  error: string | null;
  /**
   * the pi's reason when it won't let you in as you are (your name or character is
   * someone else's, or your photo's been removed), null otherwise. you're not in the
   * room while it's set.
   */
  turnedAway: string | null;
};

/**
 * keeps you in a live room while you're in it: checks in with your chat name and look
 * right away and every 15 s while the tab's visible (straight away again when it comes
 * back), and leaves when you stop being in (or the page closes). while the tab's hidden
 * (a locked phone) it doesn't check in; the stream itself keeps you in on the pi while it
 * plays (djLiveTrack). each check-in is saved on the pi for the set's replay. if the pi won't take you
 * as you are, it stops and says why, until the name or look changes.
 *
 * @param {string | null} room - the room's name, null for none (you're in no room).
 * @param {string} nickname - your chat name.
 * @param {DjRoomLook} look - the character or photo you picked.
 * @param {boolean} active - you're in: the room's open on screen, or you're listening to it. needs a name too.
 * @returns {DjRoomPresence} who's in the room, the last error, and why you were turned away if you were.
 *
 * Side effects: posts check-ins to the pi, and a leave when you stop being in and when the page hides.
 */
export function useDjRoom(room: string | null, nickname: string, look: DjRoomLook, active: boolean): DjRoomPresence {
  // tagged with their room, so going to another room never shows the last one's crowd
  const [people, setPeople] = useState<{ room: string; people: DjRoomPerson[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [turnedAway, setTurnedAway] = useState<{ as: string; reason: string } | null>(null);
  const checkingIn = active && Boolean(nickname) && room !== null;
  // the look as a string, so a new object with the same pick doesn't restart the check-ins
  const lookKey = JSON.stringify(look);
  const asKey = `${room}|${nickname}|${lookKey}`;

  useEffect(() => {
    if (!checkingIn || room === null) return;
    const lookNow = JSON.parse(lookKey) as DjRoomLook;
    let stopped = false;
    const checkIn = async () => {
      try {
        const inRoom = await checkInDjRoom(room, nickname, chatOwnerKey(), lookNow);
        if (stopped) return;
        setPeople({ room, people: inRoom });
        setError(null);
      } catch (err) {
        if (stopped) return;
        if (err instanceof ChatNameTakenError) {
          stopped = true;
          setTurnedAway({ as: `${room}|${nickname}|${lookKey}`, reason: err.message });
          return;
        }
        setError((err as Error).message);
      }
    };
    const checkInIfVisible = () => {
      if (!document.hidden && !stopped) checkIn();
    };
    checkIn();
    const timer = setInterval(checkInIfVisible, CHECK_IN_INTERVAL_MS);
    document.addEventListener("visibilitychange", checkInIfVisible);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", checkInIfVisible);
    };
  }, [checkingIn, room, nickname, lookKey]);

  // leaving only when you stop being in (or go to another room), not on a name or look
  // change, so a leave can't land after the new check-in
  useEffect(() => {
    if (!checkingIn || room === null) return;
    const leave = () => leaveDjRoom(room, chatOwnerKey());
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, [checkingIn, room]);

  return {
    people: checkingIn && people?.room === room ? people.people : null,
    error: checkingIn ? error : null,
    turnedAway: turnedAway?.as === asKey ? turnedAway.reason : null,
  };
}
