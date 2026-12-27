import { useEffect, useEffectEvent } from "react";
import { AppState } from "react-native";
import { findLiveStream } from "@/app/opium-den/djApi";
import { useDjStatus } from "~/api/queries";
import { player, usePlayer } from "~/player/player";
import { useSession } from "~/session/session";
import { comeIn, leaveRoom, listenLive, presence, stayIn, usePresence } from "./presence";

// the pi drops anyone it hasn't heard from in 40 s, so this leaves room for a missed one
const CHECK_IN_INTERVAL_MS = 15_000;

/**
 * keeps you in the room you came into while it's on screen or you're listening to it, and
 * takes you out when it's neither. in the background it goes quiet: the stream itself keeps
 * you in while it plays. draws nothing.
 */
export function RoomKeeper(): null {
  const { data: status } = useDjStatus();
  const joined = usePresence((state) => state.joined);
  const openRoom = usePresence((state) => state.openRoom);
  const track = usePlayer((state) => state.track);
  const playing = usePlayer((state) => state.playing);
  const { name, avatar, photoId, ownerKey } = useSession((state) => state.me);
  const liveRoom = track?.liveRoom ?? null;
  const listeningTo = playing ? liveRoom : null;
  const isIn = joined !== null && (openRoom === joined.room || listeningTo === joined.room);

  useEffect(() => {
    if (!isIn || joined === null) return;
    const checkIn = () => {
      if (AppState.currentState === "active") stayIn(joined);
    };
    const timer = setInterval(checkIn, CHECK_IN_INTERVAL_MS);
    const appState = AppState.addEventListener("change", checkIn);
    return () => {
      clearInterval(timer);
      appState.remove();
    };
  }, [isIn, joined]);

  const inRoom = isIn ? joined.room : null;
  const inAs = isIn ? joined.ownerKey : null;
  useEffect(() => {
    if (inRoom === null || inAs === null) return;
    const { joined: current } = presence.getState();
    // back in after leaving, like pressing play on the lock screen
    if (current) stayIn(current);
    return () => leaveRoom({ room: inRoom, ownerKey: inAs, name: "", look: null });
  }, [inRoom, inAs]);

  // a new name, dancer or login: come in again as that, and swap the stream's over too
  const comeInAgain = useEffectEvent(async () => {
    presence.setState({ turnedAway: null });
    const stream = isIn && joined !== null ? findLiveStream(status ?? null, joined.room) : null;
    if (joined === null || !stream) {
      // out of the room, so there's nobody to change. forgotten, or they'd go back in with their old look
      presence.setState({ joined: null });
      return;
    }
    const isSame = joined.name === name && joined.ownerKey === ownerKey;
    if (isSame || listeningTo !== joined.room) await comeIn(joined.room);
    else await listenLive(stream);
  });
  useEffect(() => {
    comeInAgain();
  }, [name, avatar, photoId, ownerKey]);

  // the set's over: the player would only keep trying to get it back
  const isOver = liveRoom !== null && status !== undefined && findLiveStream(status, liveRoom) === null;
  useEffect(() => {
    if (isOver) player.stop();
  }, [isOver]);

  return null;
}
