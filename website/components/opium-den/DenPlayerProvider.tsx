"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { djLiveTrack, LIVE_ROOM_PATH, LIVE_TRACK_ID, type DjRoomLook, type DjStreamStatus } from "@/app/opium-den/djApi";
import { useAudioPlayer, type AudioPlayer } from "@/components/opium-den/useAudioPlayer";
import { useChatNickname } from "@/components/opium-den/useDjChat";
import { useDjRoom, type DjRoomPresence } from "@/components/opium-den/useDjRoom";
import { useListenerId } from "@/components/opium-den/useListenerId";
import { useRoomLook } from "@/components/opium-den/useRoomLook";
import PlayerBar from "./PlayerBar";

/** a name and look to listen as, for the moment they're picked (before they're saved and read back). */
export type ListenAs = { nickname: string; look: NonNullable<DjRoomLook> };

/** the live room as the site sees it: you in it (or not), and the way to start listening. */
export type DenRoom = DjRoomPresence & {
  /**
   * starts the live stream as you (your saved name and look, or `as`), straight from the
   * tap: the stream's url brings you into the room. with no name or look yet, or one the
   * pi turned away, it takes you to the room's way in instead, which starts it once
   * you're in.
   */
  listenLive: (status: DjStreamStatus | null, as?: ListenAs) => void;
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
  setRoomOpen: (open: boolean) => void;
};

const DenPlayerContext = createContext<DenPlayerContextValue | null>(null);

// pages with no room for the bar: the kiosk screens and the admin page's own bottom nav
const BAR_HIDDEN_PATH_PREFIXES = ["/display", "/admin"];

/**
 * the opium den's one audio player, for the whole site. it lives in the root layout, so
 * a set or the stream keeps playing wherever you go. renders the minimized player (the
 * bar along the bottom) whenever something's loaded, except while that track's own full
 * view is open (its set page, or the live room), which has the controls already.
 *
 * it also keeps you in the live room (useDjRoom) for as long as you're in it: while the
 * room's open on screen during a set, and while you're listening live from anywhere on
 * the site, so you're still on the stage with the room minimized. you need a name and a
 * look to be in, and only someone in can listen (listenLive). if the pi turns your name
 * away once you're listening (someone else has it this set), it takes you to the room to
 * pick another.
 *
 * @param {object} props
 * @param {ReactNode} props.children - the site.
 * @returns {JSX.Element} the site with the player available, plus the bar.
 */
export default function DenPlayerProvider({ children }: { children: ReactNode }) {
  const player = useAudioPlayer();
  const [coveredTrackId, setCoveredTrackId] = useState<string | null>(null);
  const pathname = usePathname() ?? "";
  const hiddenHere = BAR_HIDDEN_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  const covered = player.track !== null && player.track.id === coveredTrackId;
  const router = useRouter();
  const { play } = player;

  const [roomOpen, setRoomOpen] = useState(false);
  const [nickname] = useChatNickname();
  const [look] = useRoomLook();
  const listenerId = useListenerId();
  const liveLoaded = player.track?.id === LIVE_TRACK_ID;
  const presence = useDjRoom(nickname, look, look !== null && (roomOpen || (liveLoaded && player.playing)));
  const { turnedAway } = presence;
  const onRoomPage = pathname.startsWith(LIVE_ROOM_PATH);

  const listenLive = useCallback(
    (status: DjStreamStatus | null, as?: ListenAs) => {
      const listenAs = as ?? (nickname && look && turnedAway === null ? { nickname, look } : null);
      if (listenerId && listenAs) {
        play(djLiveTrack(status, { id: listenerId, ...listenAs }));
        return;
      }
      if (!onRoomPage) router.push(LIVE_ROOM_PATH);
    },
    [nickname, look, turnedAway, listenerId, play, onRoomPage, router]
  );

  // the stream won't play under a name someone else has, so send them where they can pick another
  useEffect(() => {
    if (turnedAway !== null && liveLoaded && !onRoomPage) router.push(LIVE_ROOM_PATH);
  }, [turnedAway, liveLoaded, onRoomPage, router]);

  // once the path's changed at least once, going back stays on the site
  const firstPathRef = useRef(pathname);
  const navigatedRef = useRef(false);
  useEffect(() => {
    if (pathname !== firstPathRef.current) navigatedRef.current = true;
  }, [pathname]);
  const hasEarlierPage = useCallback(() => navigatedRef.current, []);

  return (
    <DenPlayerContext.Provider value={{ player, setCoveredTrackId, hasEarlierPage, room: { ...presence, listenLive }, setRoomOpen }}>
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
 * the live room: who's in it with you, and listenLive to start the stream.
 *
 * @returns {DenRoom} the room.
 */
export function useDenRoom(): DenRoom {
  return useDenPlayerContext().room;
}

/**
 * for the live room's page: while it's on screen and the set's on, you're in the room
 * (given a name and a look), whether or not you're listening.
 *
 * @param {boolean} open - the set's on, so the room's open.
 *
 * Side effects: sets and clears the provider's room-open flag as the page mounts and unmounts.
 */
export function useOpenRoom(open: boolean): void {
  const { setRoomOpen } = useDenPlayerContext();
  useEffect(() => {
    setRoomOpen(open);
    return () => setRoomOpen(false);
  }, [open, setRoomOpen]);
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
