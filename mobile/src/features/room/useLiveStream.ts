import * as Haptics from "expo-haptics";
import { djLiveStartedMs, djLiveThumbUrl, djLiveTrackId, liveRoomPath, type DjLiveStream } from "@/app/opium-den/djApi";
import { go } from "~/lib/go";
import { useNow } from "~/lib/useNow";
import { player, usePlayer, usePlayerInFront, useTrackState } from "~/player/player";
import { listenLive, presence } from "./presence";

const CLOCK_TICK_MS = 1000;
const MS_PER_S = 1000;

/** a live stream as the screens show it: its clock, and where the player is in it. */
export function useLiveStream(stream: DjLiveStream) {
  const trackState = useTrackState(djLiveTrackId(stream.room));
  const rewound = usePlayer((state) => state.rewound) && trackState.current;
  const positionS = usePlayerInFront((state) => (rewound ? state.positionS : 0));
  const nowMs = useNow(CLOCK_TICK_MS);
  const startMs = djLiveStartedMs(stream);
  const elapsedS = startMs === null ? null : Math.max(0, (nowMs - startMs) / MS_PER_S);

  const listen = async (atS?: number) => {
    if (await listenLive(stream, atS)) return;
    // the room says why they were turned away, and what to do about it
    if (presence.getState().openRoom !== stream.room) go(liveRoomPath(stream.room));
  };
  const toggle = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (trackState.playing) player.pause();
    else listen();
  };
  // already playing it just moves, otherwise it starts from there
  const seek = (seconds: number) => {
    if (trackState.playing) player.seekTo(seconds);
    else listen(seconds);
  };

  return {
    ...trackState,
    startMs,
    nowMs,
    elapsedS,
    cover: djLiveThumbUrl(stream),
    rewoundToS: rewound && elapsedS !== null ? Math.min(positionS, elapsedS) : null,
    toggle,
    seek,
  };
}
