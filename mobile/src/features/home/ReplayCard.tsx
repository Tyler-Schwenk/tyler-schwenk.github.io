import * as Haptics from "expo-haptics";
import { StyleSheet, View } from "react-native";
import { formatDate, formatDuration } from "@/app/admin/format";
import { djSetPagePath, djSetThumbUrl, djSetTitle, djSetTrack, djSetTrackId, type DjSet } from "@/app/opium-den/djApi";
import { replayAfter, replayAt } from "@/components/opium-den/replayRotation";
import { useSetTrace } from "~/api/queries";
import { DjNames } from "~/features/artists/DjNames";
import { go } from "~/lib/go";
import { useNow } from "~/lib/useNow";
import type { FollowWith } from "~/player/engine";
import { player, usePlayer, usePlayerInFront } from "~/player/player";
import { PlayerProblem } from "~/player/PlayerProblem";
import { AMBER, GAP, PaletteContext } from "~/theme/theme";
import { Button } from "~/ui/Button";
import { Section } from "~/ui/blocks";
import { Cover } from "~/ui/Cover";
import { SegmentText } from "~/ui/SegmentText";
import { Text } from "~/ui/Text";
import { Waveform } from "~/ui/Waveform";

const CLOCK_TICK_MS = 1000;

function setOf(sets: DjSet[], trackId: string | undefined): DjSet | undefined {
  return sets.find((set) => djSetTrackId(set.id) === trackId);
}

/** each set rolling into whatever the station's on next. */
function followIn(sets: DjSet[]): FollowWith {
  return (endedTrackId) => {
    const ended = setOf(sets, endedTrackId);
    const next = ended && replayAfter(sets, ended.id, Date.now());
    return next ? { track: djSetTrack(next.set), startAtS: next.positionS } : null;
  };
}

function ReplayPlayer({ set, clockS, sets }: { set: DjSet; clockS: number; sets: DjSet[] }) {
  const { peaks, messages } = useSetTrace(set.id);
  const isPlaying = usePlayer((state) => state.playing && state.track?.id === djSetTrackId(set.id));
  const loading = usePlayer((state) => state.loading) && isPlaying;
  const playedS = usePlayerInFront((state) => (isPlaying ? state.positionS : 0));
  const positionS = isPlaying && !loading ? playedS : clockS;
  const play = (seconds: number) => player.play(djSetTrack(set), seconds, followIn(sets));

  return (
    <Section name="On replay">
      <View style={styles.header}>
        <Cover uri={djSetThumbUrl(set)} size={56} />
        <View style={styles.words}>
          <Text variant="label" tone="muted">
            Replay, not live
          </Text>
          <Text variant="heading" numberOfLines={2} accessibilityRole="link" onPress={() => go(djSetPagePath(set.id))}>
            {djSetTitle(set)}
          </Text>
          <DjNames credits={set} variant="small" />
          <Text variant="small" tone="muted">
            {`recorded ${formatDate(set.started_at)}`}
          </Text>
        </View>
      </View>
      <SegmentText text={formatDuration(positionS)} height={40} label={`${formatDuration(positionS)} in`} />
      <Waveform
        title={djSetTitle(set)}
        peaks={peaks}
        durationS={set.duration_s}
        positionS={positionS}
        ticks={messages?.map((message) => message.offset_s) ?? []}
        onSeek={play}
      />
      <PlayerProblem trackId={djSetTrackId(set.id)} />
      <Button
        label={isPlaying ? "Pause" : "Tune in"}
        icon={isPlaying ? "pause" : "play"}
        tone="red"
        filled={!isPlaying}
        busy={loading}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          if (isPlaying) player.pause();
          else play(clockS);
        }}
      />
    </Section>
  );
}

/** what's on while nobody's live: the archive back to back around the clock, the same moment for everyone. */
export function ReplayCard({ sets }: { sets: DjSet[] }) {
  const replay = replayAt(sets, useNow(CLOCK_TICK_MS));
  // skipping around can put the player on a different set than the clock
  const tunedInId = usePlayer((state) => (state.playing && state.following ? state.track?.id : undefined));
  if (!replay) return null;
  const set = setOf(sets, tunedInId) ?? replay.set;
  return (
    <PaletteContext value={AMBER}>
      <ReplayPlayer set={set} clockS={set.id === replay.set.id ? replay.positionS : 0} sets={sets} />
    </PaletteContext>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", gap: 14 },
  words: { flex: 1, minWidth: 0, gap: GAP.xs },
});
