import { memo, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { formatDuration } from "@/app/admin/format";
import { placeholderPeaks, resamplePeaks } from "@/components/opium-den/wavePeaks";
import { usePalette } from "~/theme/theme";
import { SeekArea, shareOf } from "./SeekArea";
import { Text } from "./Text";

const BAR_PITCH_PX = 4;
const BAR_WIDTH_PX = 2.5;
const MIN_BAR_PX = 2;
const TICKS_HEIGHT_PX = 8;
const PLACEHOLDER_OPACITY = 0.4;
const PERCENT = 100;

/** a set's (or a live set's) bars, mirrored around the middle, as one svg path. */
export function barsPath(peaks: number[], widthPx: number, heightPx: number): string {
  const middle = heightPx / 2;
  return resamplePeaks(peaks, Math.floor(widthPx / BAR_PITCH_PX))
    .map((peak, i) => {
      const half = Math.max(MIN_BAR_PX, peak * heightPx) / 2;
      return `M${i * BAR_PITCH_PX + BAR_PITCH_PX / 2} ${(middle - half).toFixed(1)}V${(middle + half).toFixed(1)}`;
    })
    .join("");
}

const BarsSvg = memo(function BarsSvg({ path, widthPx, heightPx, color }: { path: string; widthPx: number; heightPx: number; color: string }) {
  return (
    <Svg width={widthPx} height={heightPx}>
      <Path d={path} stroke={color} strokeWidth={BAR_WIDTH_PX} />
    </Svg>
  );
});

/** the bars, red up to playedShare (0 to 1). null peaks draw flat while the real ones load. */
export function Bars({ peaks, widthPx, heightPx, playedShare }: { peaks: number[] | null; widthPx: number; heightPx: number; playedShare: number }) {
  const palette = usePalette();
  const path = useMemo(() => {
    const barCount = Math.floor(widthPx / BAR_PITCH_PX);
    return barCount > 0 ? barsPath(peaks ?? placeholderPeaks(barCount), widthPx, heightPx) : "";
  }, [peaks, widthPx, heightPx]);
  return (
    <View style={{ height: heightPx, opacity: peaks ? 1 : PLACEHOLDER_OPACITY }}>
      <BarsSvg path={path} widthPx={widthPx} heightPx={heightPx} color={palette.ink} />
      {playedShare > 0 && (
        <View style={[styles.played, { width: `${playedShare * PERCENT}%`, backgroundColor: palette.bg }]}>
          <BarsSvg path={path} widthPx={widthPx} heightPx={heightPx} color={palette.accent} />
        </View>
      )}
    </View>
  );
}

/** a finished set's waveform, to seek along. ticks are the moments people chatted. */
export function Waveform({
  title,
  peaks,
  durationS,
  positionS,
  ticks,
  onSeek,
  heightPx = 72,
}: {
  title: string;
  /** null while they load, or when they can't. */
  peaks: number[] | null;
  durationS: number;
  /** null when it's not the one playing. */
  positionS: number | null;
  /** seconds in. */
  ticks: number[];
  onSeek: (seconds: number) => void;
  heightPx?: number;
}) {
  const palette = usePalette();
  const [widthPx, setWidthPx] = useState(0);
  return (
    <SeekArea
      totalS={durationS}
      positionS={positionS ?? 0}
      onSeek={onSeek}
      label={`Seek ${title}`}
      describe={(seconds) => `${formatDuration(seconds)} of ${formatDuration(durationS)}`}
    >
      {(dragS) => {
        const atS = dragS ?? positionS;
        const playedShare = atS === null ? 0 : shareOf(atS, durationS);
        return (
          <View onLayout={(event) => setWidthPx(event.nativeEvent.layout.width)}>
            <View style={styles.ticks}>
              {ticks.map((seconds, i) => (
                <View
                  key={i}
                  style={[
                    styles.tick,
                    { left: `${shareOf(seconds, durationS) * PERCENT}%`, backgroundColor: atS !== null && seconds <= atS ? palette.accent : palette.muted },
                  ]}
                />
              ))}
            </View>
            <Bars peaks={peaks} widthPx={widthPx} heightPx={heightPx} playedShare={playedShare} />
            {atS !== null && <View style={[styles.playhead, { left: `${playedShare * PERCENT}%`, backgroundColor: palette.accent }]} />}
            {dragS !== null && <DragTime seconds={formatDuration(dragS)} share={playedShare} />}
          </View>
        );
      }}
    </SeekArea>
  );
}

/** where a drag would land, over the bars. */
export function DragTime({ seconds, share }: { seconds: string; share: number }) {
  const palette = usePalette();
  const side = share < 0.5 ? { left: `${share * PERCENT}%` as const } : { right: `${(1 - share) * PERCENT}%` as const };
  return (
    <View style={[styles.dragTime, side, { backgroundColor: palette.bg, borderColor: palette.accent }]} pointerEvents="none">
      <Text tone="accentSoft">{seconds}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  played: { position: "absolute", left: 0, top: 0, bottom: 0, overflow: "hidden" },
  ticks: { height: TICKS_HEIGHT_PX, marginBottom: 4 },
  tick: { position: "absolute", top: 0, bottom: 0, width: 1 },
  playhead: { position: "absolute", top: 0, bottom: 0, width: 2 },
  dragTime: { position: "absolute", top: 0, borderWidth: 1, paddingHorizontal: 8, marginHorizontal: 6 },
});
