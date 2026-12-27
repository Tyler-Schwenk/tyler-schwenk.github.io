import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, StyleSheet, View, type AccessibilityActionEvent } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import { formatDuration } from "@/app/admin/format";
import { djSetTitle, djSetTrack, type DjSet } from "@/app/opium-den/djApi";
import { errorText } from "~/api/client";
import { useSet, useSetTrace } from "~/api/queries";
import { useAction } from "~/lib/useAction";
import { player, usePlayer, useTrackState } from "~/player/player";
import { PlayerProblem } from "~/player/PlayerProblem";
import { AMBER, GAP, PaletteContext, TOUCH_TARGET, usePalette } from "~/theme/theme";
import { Button, TextButton } from "~/ui/Button";
import { Loading, Notice, Problem, Section } from "~/ui/blocks";
import { Screen } from "~/ui/Screen";
import { SeekArea, shareOf } from "~/ui/SeekArea";
import { SegmentText } from "~/ui/SegmentText";
import { Text } from "~/ui/Text";
import { Bars } from "~/ui/Waveform";
import { trimSet } from "./setEdits";
import { MIN_KEPT_S, moveEdge, toTenths, type Edge, type Kept } from "./trim";

const WAVE_HEIGHT_PX = 120;
// hearing the end starts this long before the cut, so you hear what runs into it
const END_LEAD_S = 10;
const NUDGE_S = 5;
const PERCENT = 100;
const CUT_OPACITY = 0.8;
const EDGE_NAME: Record<Edge, string> = { start: "Start", end: "End" };

/** a handle on the waveform, at one end of what's kept. */
function Handle({ edge, atS, durationS, widthPx, onMove, onLetGo }: { edge: Edge; atS: number; durationS: number; widthPx: number; onMove: (seconds: number) => void; onLetGo: (seconds: number) => void }) {
  const palette = usePalette();
  const [grabbedAtS, setGrabbedAtS] = useState(0);
  const draggedTo = (translationX: number) => grabbedAtS + (translationX / widthPx) * durationS;
  const pan = usePanGesture({
    runOnJS: true,
    onActivate: () => setGrabbedAtS(atS),
    onUpdate: (event) => onMove(draggedTo(event.translationX)),
    onDeactivate: (event) => onLetGo(draggedTo(event.translationX)),
  });
  const onAction = (event: AccessibilityActionEvent) => onMove(atS + (event.nativeEvent.actionName === "increment" ? NUDGE_S : -NUDGE_S));
  return (
    <GestureDetector gesture={pan}>
      <View
        style={[styles.handle, { left: shareOf(atS, durationS) * widthPx - TOUCH_TARGET / 2 }]}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={`Trim ${edge}`}
        accessibilityValue={{ text: formatDuration(atS) }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={onAction}
      >
        <View style={[styles.handleLine, { backgroundColor: palette.accent }]} />
        <View style={[styles.grip, { backgroundColor: palette.accent }]} />
      </View>
    </GestureDetector>
  );
}

function Trim({ set }: { set: DjSet }) {
  const palette = usePalette();
  const { duration_s: durationS } = set;
  const [kept, setKept] = useState<Kept>({ startS: 0, endS: durationS });
  const [widthPx, setWidthPx] = useState(0);
  // where to pause, while hearing the end up to the cut
  const [stopAtS, setStopAtS] = useState<number | null>(null);
  const { peaks } = useSetTrace(set.id);
  const { busy, run, notice } = useAction();
  const track = djSetTrack(set);
  const { current, playing, loading } = useTrackState(track.id);
  const positionS = usePlayer((state) => (state.track?.id === track.id ? state.positionS : null));
  const isPastStop = stopAtS !== null && playing && positionS !== null && positionS >= stopAtS;
  useEffect(() => {
    if (isPastStop) player.pause();
  }, [isPastStop]);

  const playFrom = (seconds: number, stopAt: number | null = null) => {
    setStopAtS(stopAt);
    player.play(track, seconds);
  };
  const hear = (edge: Edge, { startS, endS }: Kept) => (edge === "start" ? playFrom(startS) : playFrom(Math.max(startS, endS - END_LEAD_S), endS));
  const move = (edge: Edge, toS: number) => setKept((was) => moveEdge(was, edge, toS, durationS));
  const letGo = (edge: Edge, atS: number) => {
    const next = moveEdge(kept, edge, atS, durationS);
    setKept(next);
    hear(edge, next);
  };
  const togglePlaying = () => (playing ? player.pause() : playFrom(positionS ?? kept.startS));

  const cut = async () => {
    const isDone = await run(async () => {
      await trimSet(set.id, toTenths(kept.startS), toTenths(kept.endS));
      // the mp3 under the player's just changed, so let it load the new one next time
      if (current) player.stop();
    });
    if (isDone) router.back();
  };
  const confirm = () =>
    Alert.alert(
      "Trim it for good?",
      `Cuts ${formatDuration(kept.startS)} off the start and ${formatDuration(durationS - kept.endS)} off the end. Chat from those parts goes from the replay too.`,
      [
        { text: "Trim it", style: "destructive", onPress: cut },
        { text: "Cancel", style: "cancel" },
      ]
    );
  const isWhole = kept.startS === 0 && kept.endS === durationS;
  const startPct = `${shareOf(kept.startS, durationS) * PERCENT}%` as const;
  const cutEndPct = `${(1 - shareOf(kept.endS, durationS)) * PERCENT}%` as const;

  return (
    <>
      <Text variant="heading">{djSetTitle(set)}</Text>
      <Text tone="muted">Drag the red handles in, or play it and set each end where you&apos;ve got to. Letting go of a handle plays from there.</Text>
      <View style={styles.wave} onLayout={(event) => setWidthPx(event.nativeEvent.layout.width)}>
        <SeekArea
          totalS={durationS}
          positionS={positionS ?? kept.startS}
          onSeek={(seconds) => playFrom(seconds)}
          label="Play from"
          describe={(seconds) => `${formatDuration(seconds)} of ${formatDuration(durationS)}`}
        >
          {(dragS) => <Bars peaks={peaks} widthPx={widthPx} heightPx={WAVE_HEIGHT_PX} playedShare={shareOf(dragS ?? positionS ?? 0, durationS)} />}
        </SeekArea>
        <View style={[styles.cut, { left: 0, width: startPct, backgroundColor: palette.bg }]} />
        <View style={[styles.cut, { right: 0, width: cutEndPct, backgroundColor: palette.bg }]} />
        <Handle edge="start" atS={kept.startS} durationS={durationS} widthPx={widthPx} onMove={(seconds) => move("start", seconds)} onLetGo={(seconds) => letGo("start", seconds)} />
        <Handle edge="end" atS={kept.endS} durationS={durationS} widthPx={widthPx} onMove={(seconds) => move("end", seconds)} onLetGo={(seconds) => letGo("end", seconds)} />
      </View>
      <View style={styles.transport}>
        <Button label={playing ? "Pause" : "Play"} icon={playing ? "pause" : "play"} tone="red" filled={!playing} busy={loading} onPress={togglePlaying} style={styles.play} />
        <SegmentText text={formatDuration(positionS ?? kept.startS)} height={30} />
      </View>
      <PlayerProblem trackId={track.id} />
      {(["start", "end"] as const).map((edge) => {
        const atS = edge === "start" ? kept.startS : kept.endS;
        const name = EDGE_NAME[edge];
        return (
          <Section key={edge} name={`${name} ${formatDuration(atS)}`}>
            <View style={styles.nudges}>
              <Button label={`-${NUDGE_S}s`} accessibilityLabel={`${name} ${NUDGE_S} seconds earlier`} onPress={() => move(edge, atS - NUDGE_S)} style={styles.nudge} />
              <Button label={`+${NUDGE_S}s`} accessibilityLabel={`${name} ${NUDGE_S} seconds later`} onPress={() => move(edge, atS + NUDGE_S)} style={styles.nudge} />
              <Button label="Here" accessibilityLabel={`${name} where it's playing`} disabled={positionS === null} onPress={() => positionS !== null && move(edge, positionS)} style={styles.nudge} />
            </View>
            <TextButton label={`hear the ${edge}`} onPress={() => hear(edge, kept)} />
          </Section>
        );
      })}
      <Text tone="muted">{`Keeping ${formatDuration(kept.endS - kept.startS)} of ${formatDuration(durationS)}.`}</Text>
      <Notice {...notice} />
      <Button label="Trim it" tone="red" busy={busy} disabled={isWhole} onPress={confirm} />
    </>
  );
}

/** cutting the start and end off a recorded set, listening while you pick. it's for good. */
export function TrimScreen({ setId }: { setId: number | null }) {
  const { data: set, error, refetch } = useSet(setId);
  return (
    <PaletteContext value={AMBER}>
      <Screen>
        {setId === null && <Problem message="that link doesn't point at a set." />}
        {setId !== null && set === undefined && (error ? <Problem message={errorText(error)} onRetry={refetch} /> : <Loading what="the set" />)}
        {set && (set.duration_s > MIN_KEPT_S ? <Trim set={set} /> : <Problem message="this one's as short as a set can be. delete it instead." />)}
      </Screen>
    </PaletteContext>
  );
}

const styles = StyleSheet.create({
  wave: { height: WAVE_HEIGHT_PX, marginHorizontal: TOUCH_TARGET / 4 },
  cut: { position: "absolute", top: 0, bottom: 0, opacity: CUT_OPACITY, pointerEvents: "none" },
  handle: { position: "absolute", top: 0, bottom: 0, width: TOUCH_TARGET, alignItems: "center", justifyContent: "center" },
  handleLine: { position: "absolute", top: 0, bottom: 0, width: 2 },
  grip: { width: 14, height: 40, borderRadius: 3 },
  transport: { flexDirection: "row", alignItems: "center", gap: GAP.md },
  play: { flex: 1 },
  nudges: { flexDirection: "row", marginHorizontal: -6 },
  nudge: { flex: 1, paddingHorizontal: 10 },
});
