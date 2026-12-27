import { StyleSheet, View } from "react-native";
import { formatDuration, plural } from "@/app/admin/format";
import { djLiveTrackId, liveRoomPath, type DjLiveStream } from "@/app/opium-den/djApi";
import { DjNames } from "~/features/artists/DjNames";
import { LiveTrace } from "~/features/room/LiveTrace";
import { useLiveStream } from "~/features/room/useLiveStream";
import { go } from "~/lib/go";
import { PlayerProblem } from "~/player/PlayerProblem";
import { GAP } from "~/theme/theme";
import { Button } from "~/ui/Button";
import { Section } from "~/ui/blocks";
import { Cover } from "~/ui/Cover";
import { SegmentText } from "~/ui/SegmentText";
import { Text } from "~/ui/Text";

const TRACE_HEIGHT_PX = 190;

/** someone on air: who, how long for, the set so far, and the ways in. */
export function LiveCard({ stream }: { stream: DjLiveStream }) {
  const live = useLiveStream(stream);
  return (
    <Section name="On air">
      <View style={styles.header}>
        <Cover uri={live.cover} size={56} />
        <View style={styles.who}>
          <Text variant="label" tone="accent">
            Live now
          </Text>
          <DjNames credits={stream} variant="heading" numberOfLines={2} />
          <Text variant="small" tone="muted">
            {plural(stream.listeners, "listener")}
          </Text>
        </View>
        {live.elapsedS !== null && <SegmentText text={formatDuration(live.elapsedS)} height={34} label={`On for ${formatDuration(live.elapsedS)}`} />}
      </View>
      {live.startMs !== null && (
        <LiveTrace room={stream.room} startMs={live.startMs} nowMs={live.nowMs} rewoundToS={live.rewoundToS} onSeek={live.seek} heightPx={TRACE_HEIGHT_PX} />
      )}
      <PlayerProblem trackId={djLiveTrackId(stream.room)} />
      <View style={styles.buttons}>
        <Button
          label={live.playing ? "Pause" : "Listen"}
          icon={live.playing ? "pause" : "play"}
          tone="red"
          filled={!live.playing}
          busy={live.loading}
          onPress={live.toggle}
          style={styles.button}
        />
        <Button label="Room and chat" onPress={() => go(liveRoomPath(stream.room))} style={styles.button} />
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 14 },
  who: { flex: 1, minWidth: 0, gap: 2 },
  buttons: { flexDirection: "row", gap: GAP.sm, marginHorizontal: -6 },
  button: { flex: 1, paddingHorizontal: 12 },
});
