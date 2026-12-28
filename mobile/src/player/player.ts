import { useIsFocused } from "expo-router";
import { AppState } from "react-native";
import type { SavedPositions } from "@/components/opium-den/setPositions";
import { useStore } from "~/lib/store";
import { readSaved, save } from "~/lib/storage";
import { PlayerEngine, type PlayerState } from "./engine";
import { createNativePlayer } from "./nativePlayer";

const POSITIONS_KEY = "den-set-positions";

/** the app's one player. */
export const player = new PlayerEngine({
  native: createNativePlayer(),
  now: Date.now,
  isForeground: () => AppState.currentState === "active",
  loadPositions: async () => (await readSaved<SavedPositions>(POSITIONS_KEY)) ?? {},
  savePositions: (positions) => save(POSITIONS_KEY, positions),
});

export function usePlayer<S>(select: (state: PlayerState) => S): S {
  return useStore(player, select);
}

/** usePlayer for what moves as it plays, like the position. pages stay mounted behind the one you're on, so those hold still. */
export function usePlayerInFront<S>(select: (state: PlayerState) => S): S {
  return useStore(player, select, useIsFocused());
}

/** how one track's doing in the player, for its buttons. */
export function useTrackState(trackId: string | null): { current: boolean; playing: boolean; loading: boolean } {
  const current = usePlayer((state) => trackId !== null && state.track?.id === trackId);
  const playing = usePlayer((state) => state.playing);
  const loading = usePlayer((state) => state.loading);
  return { current, playing: current && playing, loading: current && loading };
}
