"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { djLiveTrack, liveRoomPath, type DjLiveStream, type DjRoomLook } from "@/app/opium-den/djApi";
import { useAudioPlayer, type AudioPlayer } from "@/components/opium-den/useAudioPlayer";
import { useChatNickname } from "@/components/opium-den/useDjChat";
import { useDjRoom, type DjRoomPresence } from "@/components/opium-den/useDjRoom";
import { useListenerId } from "@/components/opium-den/useListenerId";
import { usePlayerShortcuts } from "@/components/opium-den/usePlayerShortcuts";
import { useRoomLook } from "@/components/opium-den/useRoomLook";
import PlayerBar from "./PlayerBar";

/** a name and look to listen as, for the moment they're picked (before they're saved and read back). */
export type ListenAs = { nickname: string; look: NonNullable<DjRoomLook> };

/** the live room you're in as the site sees it: you in it (or not), and the way to start listening. */
export type DenRoom = DjRoomPresence & {
  /**
   * starts a live room's stream as you (your saved name and look, or `as`), straight from
   * the tap: the stream's url brings you into that room. atS plays it from that far into
   * the set instead of live. with no name or look yet, or one the pi turned away, it takes
   * you to that room's way in instead, which starts it (live) once you're in.
   */
  listenLive: (stream: DjLiveStream, as?: ListenAs, atS?: number) => void;
};

/**
 * the player, which track's full view is on screen (the bar steps aside for it), whether
 * there's an earlier page on the site to go back to, and the live room.
 */
type DenPlayerContextValue = {
  player: AudioPlayer;
  setCoveredTrackId: (trackId: string | null) => void;
  hasEarlierPage: () => boolean;
  room: DenRoom;
  setOpenRoom: (room: string | null) => void;
};

const DenPlayerContext = createContext<DenPlayerContextValue | null>(null);

/**
 * the opium den's one audio player, for the whole site. it lives in the root layout (the
 * main site and opiumden.live each have their own), so
 * a set or the stream keeps playing wherever you go, with keyboard shortcuts on the den's
 * pages (usePlayerShortcuts). renders the minimized player (the
 * bar along the bottom) whenever something's loaded, except while that track's own full
 * view is open (its set page, or the live room), which has the controls already.
 *
 * it also keeps you in a live room (useDjRoom) for as long as you're in it: while a
 * room's open on screen during its set, or else the room whose stream you're listening to
 * from anywhere on the site, so you're still on its stage with it minimized. several djs
 * can be on at once, each in their own room; you're in one at a time. you need a name and
 * a look to be in, and only someone in can listen (listenLive). if the pi turns your name
 * away once you're listening (someone else has it this set), it takes you to that room to
 * pick another.
 *
 * @param {object} props
 * @param {ReactNode} props.children - the site.
 * @param {string[]} [props.barHiddenOn] - path prefixes of pages with no room for the bar.
 * @param {string} [props.shortcutsOn] - path prefix of the pages the keyboard shortcuts work on. everywhere by default.
 * @returns {JSX.Element} the site with the player available, plus the bar.
 */
export default function DenPlayerProvider({
  children,
  barHiddenOn = [],
  shortcutsOn = "/",
}: {
  children: ReactNode;
  barHiddenOn?: string[];
  shortcutsOn?: string;
}) {
  const player = useAudioPlayer();
  usePlayerShortcuts(player, shortcutsOn);
  const [coveredTrackId, setCoveredTrackId] = useState<string | null>(null);
  const pathname = usePathname() ?? "";
  const hiddenHere = barHiddenOn.some((prefix) => pathname.startsWith(prefix));
  const covered = player.track !== null && player.track.id === coveredTrackId;
  const router = useRouter();
  const { play } = player;

  // the live room open on screen, null when none is
  const [openRoom, setOpenRoom] = useState<string | null>(null);
  const [nickname] = useChatNickname();
  const [look] = useRoomLook();
  const listenerId = useListenerId();
  const loadedRoom = player.track?.liveRoom ?? null;
  const listeningRoom = player.playing ? loadedRoom : null;
  const presenceRoom = openRoom ?? listeningRoom;
  const presence = useDjRoom(presenceRoom, nickname, look, look !== null && presenceRoom !== null);
  const { turnedAway } = presence;

  const listenLive = useCallback(
    (stream: DjLiveStream, as?: ListenAs, atS?: number) => {
      const listenAs = as ?? (nickname && look && turnedAway === null ? { nickname, look } : null);
      if (listenerId && listenAs) {
        play(djLiveTrack(stream, { id: listenerId, ...listenAs }), atS);
        return;
      }
      if (openRoom !== stream.room) router.push(liveRoomPath(stream.room));
    },
    [nickname, look, turnedAway, listenerId, play, openRoom, router]
  );

  // the stream won't play under a name someone else has, so send them where they can pick another
  useEffect(() => {
    if (turnedAway !== null && openRoom === null && listeningRoom !== null) router.push(liveRoomPath(listeningRoom));
  }, [turnedAway, openRoom, listeningRoom, router]);

  // once the path's changed at least once, going back stays on the site
  const firstPathRef = useRef(pathname);
  const navigatedRef = useRef(false);
  useEffect(() => {
    if (pathname !== firstPathRef.current) navigatedRef.current = true;
  }, [pathname]);
  const hasEarlierPage = useCallback(() => navigatedRef.current, []);

  return (
    <DenPlayerContext.Provider value={{ player, setCoveredTrackId, hasEarlierPage, room: { ...presence, listenLive }, setOpenRoom }}>
      {children}
      {!hiddenHere && !covered && <PlayerBar player={player} />}
    </DenPlayerContext.Provider>
  );
}

/**
 * the context, or a clear error when DenPlayerProvider's missing.
 *
 * @returns {DenPlayerContextValue} the context.
 * @throws {Error} when used outside the root layout's provider.
 */
function useDenPlayerContext(): DenPlayerContextValue {
  const context = useContext(DenPlayerContext);
  if (!context) throw new Error("useDenPlayer needs DenPlayerProvider -- it's set up in app/layout.tsx");
  return context;
}

/**
 * the site's shared player.
 *
 * @returns {AudioPlayer} the player.
 */
export function useDenPlayer(): AudioPlayer {
  return useDenPlayerContext().player;
}

/**
 * for a track's full view (a set page, the live room): hides the player bar while this
 * page is up and that track's the one loaded, since the page has its own controls.
 *
 * @param {string | null} trackId - the track this page is the full view of, null while it's unknown.
 *
 * Side effects: sets and clears the provider's covered track as the page mounts and unmounts.
 */
export function useCoverPlayerBar(trackId: string | null): void {
  const { setCoveredTrackId } = useDenPlayerContext();
  useEffect(() => {
    setCoveredTrackId(trackId);
    return () => setCoveredTrackId(null);
  }, [trackId, setCoveredTrackId]);
}

/**
 * the live room you're in: who's in it with you, and listenLive to start a stream.
 *
 * @returns {DenRoom} the room.
 */
export function useDenRoom(): DenRoom {
  return useDenPlayerContext().room;
}

/**
 * for a live room's page: while it's on screen and its set's on, you're in that room
 * (given a name and a look), whether or not you're listening.
 *
 * @param {string | null} room - the room on screen while its set's on, null when it's closed.
 *
 * Side effects: sets and clears the provider's open room as the page mounts and unmounts.
 */
export function useOpenRoom(room: string | null): void {
  const { setOpenRoom } = useDenPlayerContext();
  useEffect(() => {
    setOpenRoom(room);
    return () => setOpenRoom(null);
  }, [room, setOpenRoom]);
}

/**
 * for a track's full view: shrinks it back to the player bar. goes back to whatever page
 * you were on (scroll and all) when there is one on the site, or to the fallback when the
 * full view's the first page you landed on. the audio keeps playing either way.
 *
 * @param {string} fallbackPath - where to go when there's no earlier page on the site.
 * @returns {() => void} minimizes the full view.
 *
 * Side effects: navigates.
 */
export function useMinimizePlayer(fallbackPath: string): () => void {
  const { hasEarlierPage } = useDenPlayerContext();
  const router = useRouter();
  return useCallback(() => {
    if (hasEarlierPage()) router.back();
    else router.push(fallbackPath);
  }, [hasEarlierPage, router, fallbackPath]);
}
