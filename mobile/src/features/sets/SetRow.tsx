import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { formatDate, formatDuration, plural } from "@/app/admin/format";
import { djSetPagePath, djSetThumbUrl, djSetTitle, djsOn, type DjSet } from "@/app/opium-den/djApi";
import { traceShare } from "@/components/opium-den/traceScale";
import { useSetTrace } from "~/api/queries";
import { DjNames } from "~/features/artists/DjNames";
import { go } from "~/lib/go";
import { usePalette } from "~/theme/theme";
import { Cover } from "~/ui/Cover";
import { EqBars } from "~/ui/EqBars";
import { Icon } from "~/ui/icons";
import { Text } from "~/ui/Text";
import { Waveform } from "~/ui/Waveform";
import { useSetPlayer } from "./useSetPlayer";

const COVER_PX = 60;
const WAVE_HEIGHT_PX = 44;
// the longest set's share of the row, leaving room for its length past the end
const TRACE_WIDTH_PCT = 80;

function CoverButton({ set, playing, loading, onPress }: { set: DjSet; playing: boolean; loading: boolean; onPress: () => void }) {
  const palette = usePalette();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${playing ? "Pause" : "Play"} ${djSetTitle(set)}`}>
      <Cover uri={djSetThumbUrl(set)} size={COVER_PX} />
      <View style={[styles.badge, { backgroundColor: palette.bg }]}>
        {loading ? <ActivityIndicator size="small" color={palette.accent} /> : playing ? <EqBars moving /> : <Icon name="play" size={16} color={palette.accent} />}
      </View>
    </Pressable>
  );
}

/** one past set: its cover plays it, its name opens it, and its waveform (drawn to scale against the longest) seeks it. */
export function SetRow({ set, longestS, showDj = true }: { set: DjSet; longestS: number; showDj?: boolean }) {
  const palette = usePalette();
  const { peaks, messages } = useSetTrace(set.id);
  const { playing, loading, current, positionS, toggle, seek } = useSetPlayer(set);
  const title = djSetTitle(set);
  const namesDjs = djsOn(set).length > 1 || (showDj && djsOn(set).length > 0);
  const meta = [set.title ? formatDate(set.started_at) : "untitled set"];
  if (messages && messages.length > 0) meta.push(plural(messages.length, "msg"));

  return (
    <View style={[styles.row, { borderColor: palette.line }]}>
      <View style={styles.top}>
        <CoverButton set={set} playing={playing} loading={loading} onPress={() => toggle()} />
        <View style={styles.words}>
          <Text variant="heading" tone={current ? "accentSoft" : "ink"} numberOfLines={3} accessibilityRole="link" onPress={() => go(djSetPagePath(set.id))}>
            {title}
          </Text>
          {namesDjs && <DjNames credits={set} variant="small" />}
          <Text variant="small" tone="muted">
            {meta.join(" · ")}
          </Text>
        </View>
      </View>
      <View style={styles.trace}>
        <View style={{ width: `${traceShare(set.duration_s, longestS) * TRACE_WIDTH_PCT}%` }}>
          <Waveform
            title={title}
            peaks={peaks}
            durationS={set.duration_s}
            positionS={positionS}
            ticks={messages?.map((message) => message.offset_s) ?? []}
            onSeek={seek}
            heightPx={WAVE_HEIGHT_PX}
          />
        </View>
        <Text variant="small" tone="muted">
          {formatDuration(set.duration_s)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { borderBottomWidth: 1, paddingVertical: 18, gap: 10 },
  top: { flexDirection: "row", gap: 14 },
  words: { flex: 1, minWidth: 0, gap: 2 },
  trace: { flexDirection: "row", alignItems: "center", gap: 8 },
  badge: { position: "absolute", right: 0, bottom: 0, width: 26, height: 24, alignItems: "center", justifyContent: "center" },
});
