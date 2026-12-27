import { router } from "expo-router";
import { useEffect } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatDuration } from "@/app/admin/format";
import type { PlayerTrack } from "@/app/opium-den/djApi";
import { go } from "~/lib/go";
import { useNow } from "~/lib/useNow";
import { AMBER, GAP, GREEN, PAGE_MAX_WIDTH, PaletteContext, usePalette } from "~/theme/theme";
import { Button, IconButton } from "~/ui/Button";
import { Section } from "~/ui/blocks";
import { Cover } from "~/ui/Cover";
import { SeekArea, shareOf } from "~/ui/SeekArea";
import { SegmentText } from "~/ui/SegmentText";
import { Text } from "~/ui/Text";
import { liveEdgeS } from "./engine";
import { player, usePlayer } from "./player";
import { PlayerProblem } from "./PlayerProblem";
import { SkipButton } from "./SkipButton";

const COVER_PX = 220;
const CLOCK_TICK_MS = 1000;
const MS_PER_S = 1000;
const MS_PER_MIN = 60_000;
const SLEEP_CHOICES_MIN = [15, 30, 60, 90];
const PERCENT = 100;

/** the seek bar: a set's length, or a live set so far. */
function Progress({ track }: { track: PlayerTrack }) {
  const palette = usePalette();
  const nowMs = useNow(CLOCK_TICK_MS, track.live);
  const playedS = usePlayer((state) => state.positionS);
  const lengthS = usePlayer((state) => state.durationS);
  const rewound = usePlayer((state) => state.rewound);
  const totalS = track.live ? liveEdgeS(track, nowMs) : lengthS;
  if (!totalS) return null;
  const positionS = track.live && !rewound ? totalS : playedS;
  const describe = (seconds: number) => (track.live ? `${formatDuration(totalS - seconds)} behind live` : `${formatDuration(seconds)} of ${formatDuration(totalS)}`);

  return (
    <SeekArea totalS={totalS} positionS={positionS} onSeek={(seconds) => player.seekTo(seconds)} label={`Seek ${track.title}`} describe={describe}>
      {(dragS) => {
        const atS = dragS ?? positionS;
        const share = `${shareOf(atS, totalS) * PERCENT}%` as const;
        return (
          <View style={styles.progress}>
            <View style={[styles.rail, { backgroundColor: palette.line }]}>
              <View style={[styles.railDone, { width: share, backgroundColor: palette.accent }]} />
              <View style={[styles.knob, { left: share, backgroundColor: palette.accent }]} />
            </View>
            <View style={styles.times}>
              <Text variant="small" tone="muted">
                {track.live ? "start" : formatDuration(atS)}
              </Text>
              <Text variant="small" tone={track.live && atS >= totalS ? "accentSoft" : "muted"}>
                {track.live ? (atS >= totalS ? "live" : `-${formatDuration(totalS - atS)}`) : formatDuration(totalS)}
              </Text>
            </View>
          </View>
        );
      }}
    </SeekArea>
  );
}

function SleepTimer() {
  const sleepAtMs = usePlayer((state) => state.sleepAtMs);
  const nowMs = useNow(CLOCK_TICK_MS, sleepAtMs !== null);
  if (sleepAtMs !== null) {
    const left = formatDuration(Math.max(0, (sleepAtMs - nowMs) / MS_PER_S));
    return (
      <Section name="Sleep timer">
        <View style={styles.row}>
          <SegmentText text={left} height={30} label={`Stops in ${left}`} />
          <Button label="Turn off" onPress={() => player.setSleepTimer(null)} />
        </View>
      </Section>
    );
  }
  return (
    <Section name="Sleep timer">
      <View style={styles.choices}>
        {SLEEP_CHOICES_MIN.map((minutes) => (
          <Button key={minutes} label={`${minutes} min`} accessibilityLabel={`Stop in ${minutes} minutes`} onPress={() => player.setSleepTimer(minutes * MS_PER_MIN)} />
        ))}
      </View>
    </Section>
  );
}

/** the full player: what's on, seeking, skipping, and the sleep timer. */
export function PlayerScreen() {
  const insets = useSafeAreaInsets();
  const track = usePlayer((state) => state.track);
  const playing = usePlayer((state) => state.playing);
  const loading = usePlayer((state) => state.loading);
  const rewound = usePlayer((state) => state.rewound);
  const isEmpty = track === null;
  useEffect(() => {
    if (isEmpty && router.canGoBack()) router.back();
  }, [isEmpty]);
  if (track === null) return null;

  const palette = track.live ? GREEN : AMBER;
  const openTrack = () => {
    router.back();
    // once this has closed, so it opens in the tab underneath and not the first one
    setTimeout(() => go(track.href));
  };
  return (
    <PaletteContext value={palette}>
      <ScrollView style={{ backgroundColor: palette.bg }} contentContainerStyle={[styles.page, { paddingTop: insets.top + GAP.sm, paddingBottom: insets.bottom + GAP.lg }]}>
        <IconButton icon="down" label="Close the player" onPress={() => router.back()} />
        <View style={styles.cover}>
          <Cover uri={track.artSrc} size={COVER_PX} />
        </View>
        <View style={styles.words}>
          <Text variant="heading" style={styles.centered}>
            {track.title}
          </Text>
          <Text tone="muted" style={styles.centered}>
            {track.subtitle}
          </Text>
        </View>
        <Progress track={track} />
        <PlayerProblem trackId={track.id} />
        <View style={styles.controls}>
          <SkipButton direction="back" />
          <Button
            label={playing ? "Pause" : "Play"}
            icon={playing ? "pause" : "play"}
            tone="red"
            filled={!playing}
            busy={loading}
            onPress={() => (playing ? player.pause() : player.play(track))}
            style={styles.play}
          />
          <SkipButton direction="forward" disabled={track.live && !rewound} />
        </View>
        {rewound && <Button label="Go live" onPress={() => player.goLive()} />}
        <View style={styles.choices}>
          <Button label={track.live ? "Room and chat" : "Open the set"} onPress={openTrack} />
          <Button label="Stop" icon="stop" onPress={() => player.stop()} />
        </View>
        <SleepTimer />
      </ScrollView>
    </PaletteContext>
  );
}

const styles = StyleSheet.create({
  page: { width: "100%", maxWidth: PAGE_MAX_WIDTH, alignSelf: "center", paddingHorizontal: GAP.lg, gap: GAP.md },
  cover: { alignItems: "center" },
  words: { gap: GAP.xs },
  centered: { textAlign: "center" },
  progress: { paddingTop: 16 },
  rail: { height: 4 },
  railDone: { height: 4 },
  knob: { position: "absolute", top: -6, width: 16, height: 16, borderRadius: 8, marginLeft: -8 },
  times: { flexDirection: "row", justifyContent: "space-between", paddingTop: 10 },
  controls: { flexDirection: "row", alignItems: "center", gap: GAP.sm },
  play: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  choices: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: GAP.sm },
});
