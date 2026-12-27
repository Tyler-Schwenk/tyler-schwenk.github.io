import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { formatDuration, parseBackendTime } from "@/app/admin/format";
import type { DjChatMessage } from "@/app/opium-den/djApi";
import { useLiveTrace, useRoomChat } from "~/api/queries";
import { useBlocks, withoutBlocked } from "~/features/moderation/blocks";
import { usePalette } from "~/theme/theme";
import { SeekArea, shareOf } from "~/ui/SeekArea";
import { Text } from "~/ui/Text";
import { Bars, DragTime } from "~/ui/Waveform";
import { PERSON_HEIGHT_PX } from "./People";

// how far across the pen sits. past it is the set still to come
const PEN_SHARE = 0.84;
// where the latest messages hang: over the bars, then under them
const FLAG_COUNT = 2;
// past this far across, a flag hangs left of its line so it doesn't run off the edge
const FLAG_FLIP_SHARE = 0.55;
const GRID_LINES = [0.2, 0.4, 0.6, 0.8];
const MS_PER_S = 1000;
const PERCENT = 100;

type Placed = { message: DjChatMessage; share: number };

/** this set's messages, each with how far along the time so far it was said (0 to 1). */
export function placeMessages(messages: DjChatMessage[], startMs: number, nowMs: number): Placed[] {
  return messages
    .map((message) => ({ message, ms: parseBackendTime(message.created_at).getTime() }))
    .filter(({ ms }) => ms >= startMs && ms <= nowMs)
    .map(({ message, ms }) => ({ message, share: (ms - startMs) / Math.max(1, nowMs - startMs) }));
}

function Flag({ placed, low }: { placed: Placed; low: boolean }) {
  const palette = usePalette();
  const flipped = placed.share > FLAG_FLIP_SHARE;
  const side = flipped
    ? { right: `${(1 - placed.share) * PERCENT}%` as const, borderRightWidth: 1, paddingRight: 6, alignItems: "flex-end" as const }
    : { left: `${placed.share * PERCENT}%` as const, borderLeftWidth: 1, paddingLeft: 6 };
  return (
    <View style={[styles.flag, low ? styles.flagLow : styles.flagHigh, side, { borderColor: palette.ink }]} pointerEvents="none">
      <Text variant="small" tone="muted" numberOfLines={1} style={{ backgroundColor: palette.raised }}>
        {placed.message.nickname}
      </Text>
      <Text variant="small" numberOfLines={2} style={{ backgroundColor: palette.raised }}>
        {placed.message.content}
      </Text>
    </View>
  );
}

/**
 * a live set so far, like the site's chart paper: its sound up to the pen, a tick for every
 * chat message, and the set so far to seek back into. children stand on it (the room's
 * people); without them the latest messages are pinned on instead.
 */
export function LiveTrace({
  room,
  startMs,
  nowMs,
  rewoundToS,
  onSeek,
  heightPx,
  children,
}: {
  room: string;
  startMs: number;
  nowMs: number;
  /** where the player's rewound to in this set, null while it's live or not playing it. */
  rewoundToS: number | null;
  onSeek: (seconds: number) => void;
  heightPx: number;
  children?: ReactNode;
}) {
  const palette = usePalette();
  const [widthPx, setWidthPx] = useState(0);
  const { data: trace } = useLiveTrace(room);
  const { data: messages } = useRoomChat(room, children !== undefined);
  const placed = placeMessages(withoutBlocked(messages ?? [], useBlocks()), startMs, nowMs);
  const flags = children === undefined ? placed.slice(-FLAG_COUNT).reverse() : [];

  const elapsedS = Math.max(0, (nowMs - startMs) / MS_PER_S);
  const peaks = trace?.peaks ?? [];
  const coveredS = peaks.length * (trace?.interval_s ?? 0);
  const paperPx = widthPx * PEN_SHARE;
  const barsPx = paperPx * shareOf(coveredS, elapsedS);
  const behind = (seconds: number) => `-${formatDuration(Math.max(0, elapsedS - seconds))}`;

  return (
    <View
      style={[styles.paper, { height: heightPx, backgroundColor: palette.raised, borderColor: palette.line }]}
      onLayout={(event) => setWidthPx(event.nativeEvent.layout.width)}
    >
      {GRID_LINES.map((share) => (
        <View key={share} style={[styles.gridLine, { left: `${share * PERCENT}%`, backgroundColor: palette.line }]} />
      ))}
      <SeekArea
        totalS={elapsedS}
        positionS={rewoundToS ?? elapsedS}
        onSeek={onSeek}
        label="The set so far. Seek to play from earlier"
        describe={(seconds) => (rewoundToS === null && seconds >= elapsedS ? "live" : `${behind(seconds)} behind live`)}
        floorPx={children === undefined ? 0 : PERSON_HEIGHT_PX}
        style={styles.setSoFar}
      >
        {(dragS) => {
          const atS = dragS ?? rewoundToS;
          const share = atS === null ? null : shareOf(atS, elapsedS);
          return (
            <View style={StyleSheet.absoluteFill}>
              <View style={styles.ticks}>
                {placed.map(({ message, share: at }) => (
                  <View key={message.id} style={[styles.tick, { left: `${at * PERCENT}%`, backgroundColor: palette.muted }]} />
                ))}
              </View>
              {barsPx > 0 && (
                <View style={[styles.bars, children !== undefined && styles.barsRaised, { width: barsPx }]}>
                  <Bars peaks={peaks} widthPx={barsPx} heightPx={heightPx * 0.5} playedShare={atS === null ? 0 : shareOf(atS, coveredS)} />
                </View>
              )}
              {flags.map((flag, i) => (
                <Flag key={flag.message.id} placed={flag} low={i % 2 === 1} />
              ))}
              {share !== null && <View style={[styles.playhead, { left: `${share * PERCENT}%`, backgroundColor: palette.accent }]} />}
              {dragS !== null && share !== null && <DragTime seconds={behind(dragS)} share={share} />}
            </View>
          );
        }}
      </SeekArea>
      <View style={[styles.pen, { backgroundColor: palette.accent, opacity: rewoundToS === null ? 1 : 0.35 }]} pointerEvents="none">
        <View style={[styles.penTip, { backgroundColor: palette.accent }]} />
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  paper: { borderWidth: 1, overflow: "hidden" },
  gridLine: { position: "absolute", top: 0, bottom: 0, width: 1 },
  setSoFar: { position: "absolute", left: 0, top: 0, bottom: 0, width: `${PEN_SHARE * PERCENT}%` },
  ticks: { height: 9 },
  tick: { position: "absolute", top: 0, bottom: 0, width: 1 },
  bars: { position: "absolute", left: 0, top: "25%" },
  // leaves the floor to the people
  barsRaised: { top: "10%" },
  flag: { position: "absolute", maxWidth: "62%" },
  flagHigh: { top: 12 },
  flagLow: { bottom: 8 },
  playhead: { position: "absolute", top: 0, bottom: 0, width: 2 },
  pen: { position: "absolute", top: 0, bottom: 0, width: 1.5, left: `${PEN_SHARE * PERCENT}%` },
  penTip: { position: "absolute", top: "35%", left: -4.5, width: 10, height: 10, borderRadius: 5 },
});
