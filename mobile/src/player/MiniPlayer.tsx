import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { formatDuration } from "@/app/admin/format";
import { go } from "~/lib/go";
import { AMBER, GREEN, PaletteContext } from "~/theme/theme";
import { IconButton } from "~/ui/Button";
import { Cover } from "~/ui/Cover";
import { shareOf } from "~/ui/SeekArea";
import { Text } from "~/ui/Text";
import { player, usePlayer } from "./player";

const COVER_PX = 42;
const PERCENT = 100;

function statusLine(state: { error: string | null; reconnecting: boolean; positionS: number; durationS: number }, subtitle: string): string {
  if (state.error) return state.error;
  if (state.reconnecting) return "getting the connection back...";
  return state.durationS > 0 ? `${formatDuration(state.positionS)} of ${formatDuration(state.durationS)}` : subtitle;
}

/** what's playing, over the tabs on every page. tap it for the full player. */
export function MiniPlayer() {
  const state = usePlayer((current) => current);
  const { track, playing, loading, positionS, durationS } = state;
  if (track === null) return null;
  const palette = track.live ? GREEN : AMBER;
  const togglePlaying = () => (playing ? player.pause() : player.play(track));

  return (
    <PaletteContext value={palette}>
      <View style={[styles.bar, { backgroundColor: palette.raised, borderColor: palette.line }]}>
        <View style={[styles.progress, { width: `${shareOf(positionS, durationS) * PERCENT}%`, backgroundColor: palette.accent }]} />
        <Pressable
          onPress={() => go("/player")}
          style={styles.track}
          accessibilityRole="button"
          accessibilityLabel={`${playing ? "Playing" : "Paused"}: ${track.title}, ${track.subtitle}`}
          accessibilityHint="Opens the player"
        >
          <Cover uri={track.artSrc} size={COVER_PX} />
          <View style={styles.words}>
            <Text variant="label" numberOfLines={1}>
              {track.title}
            </Text>
            <Text variant="small" tone={state.error ? "accentSoft" : "muted"} numberOfLines={1}>
              {statusLine(state, track.subtitle)}
            </Text>
          </View>
        </Pressable>
        <IconButton icon={loading ? undefined : playing ? "pause" : "play"} label={playing ? "Pause" : "Play"} onPress={togglePlaying} color={palette.accent}>
          {loading && <ActivityIndicator color={palette.accent} />}
        </IconButton>
        <IconButton icon="close" label="Stop listening" size={16} onPress={() => player.stop()} color={palette.muted} />
      </View>
    </PaletteContext>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", borderTopWidth: 1, paddingLeft: 12 },
  progress: { position: "absolute", left: 0, top: -1, height: 2 },
  track: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 },
  words: { flex: 1, minWidth: 0 },
});
