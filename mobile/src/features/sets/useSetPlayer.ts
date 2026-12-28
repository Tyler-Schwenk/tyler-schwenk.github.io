import * as Haptics from "expo-haptics";
import { djSetTrack, type DjSet } from "@/app/opium-den/djApi";
import { player, usePlayerInFront, useTrackState } from "~/player/player";

/** a set and the player: whether it's the one playing, where it's got to, and playing it. */
export function useSetPlayer(set: DjSet) {
  const track = djSetTrack(set);
  const trackState = useTrackState(track.id);
  const positionS = usePlayerInFront((state) => (state.track?.id === track.id ? state.positionS : null));
  return {
    ...trackState,
    /** null while it isn't the one loaded. */
    positionS,
    /** where it was left off, null from the top. */
    savedS: trackState.current ? null : player.savedPosition(track.id),
    toggle: (startAtS?: number) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      if (trackState.current) player.toggle(track);
      else player.play(track, startAtS);
    },
    seek: (seconds: number) => player.play(track, seconds),
  };
}
