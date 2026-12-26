"use client";

import type { ReactNode } from "react";
import { formatDuration, parseBackendTime } from "@/app/admin/format";
import { fetchDjChat, fetchDjLiveTrace, type DjChatMessage, type DjLiveTrace } from "@/app/opium-den/djApi";
import { useRoomPoll } from "@/components/opium-den/useRoomPoll";
import { useScrub } from "@/lib/useScrub";
import AlertSignup from "./AlertSignup";
import styles from "./hifi.module.css";
import SegmentText from "./SegmentText";
import { RangeOverlay } from "./SliderBar";
import { BAR_PITCH_PX, resamplePeaks, useElementWidth, useHoverFraction, WaveBars } from "./Waveform";

// as often as the section checks the status. the room itself polls much quicker
const CHAT_POLL_INTERVAL_MS = 15000;
// the pi measures a level a second; every 10 s is plenty for a trace this size
const TRACE_POLL_INTERVAL_MS = 10000;
// how far across the paper the pen sits. the stretch past it is the blank paper still to come
const PEN_AT = 0.84;
// where pinned messages hang, newest first: over the middle, under it, then a lower lane
// over it, so the newest (hanging left off the pen) doesn't land on the one before it
const FLAG_LANES = ["top-3.5", "bottom-7", "top-[4.25rem]"];
// how many of the latest messages get pinned on phones, where there's less room
const FLAG_PHONE_COUNT = 1;
// past this far across, a flag hangs left of its line so it doesn't run off the paper
const FLAG_FLIP_AT = 0.6;
// the trace's insets: even top and bottom on the monitor; in the room it's raised to leave the floor for people
const TRACE_INSET_MONITOR = "top-6 bottom-6";
const TRACE_INSET_ROOM = "top-4 bottom-14 sm:bottom-16";
// the trace's middle line on the paper, for the pen and the paper still to come: half the inset difference above center in the room
const MIDLINE_MONITOR = "top-1/2";
const MIDLINE_ROOM = "top-[calc(50%-1.25rem)] sm:top-[calc(50%-1.5rem)]";
const MS_PER_S = 1000;
const PERCENT = 100;
// a drag that lets go this close to the pen is live, so no playhead is drawn short of it
const AT_PEN_S = 1;

/** a chat message placed on the trace: how far along it is, 0 to 1 of the time so far. */
type PlacedMessage = { message: DjChatMessage; at: number };

/** the trace as a seek bar into the set so far. */
export type LiveSeek = {
  /** where the player's rewound to (seconds since the set started), null while it's live or not playing this set. */
  positionS: number | null;
  /** play from there (near the pen, that's live). */
  onSeek: (seconds: number) => void;
};

/**
 * places the room's messages from this set along the time so far.
 *
 * @param {DjChatMessage[]} messages - the room's recent chat.
 * @param {number} startMs - when the set started.
 * @param {number} nowMs - now.
 * @returns {PlacedMessage[]} this set's messages, oldest first, each with its spot.
 */
function placeMessages(messages: DjChatMessage[], startMs: number, nowMs: number): PlacedMessage[] {
  const spanMs = Math.max(1, nowMs - startMs);
  return messages
    .map((message) => ({ message, ms: parseBackendTime(message.created_at).getTime() }))
    .filter(({ ms }) => ms >= startMs && ms <= nowMs)
    .map(({ message, ms }) => ({ message, at: (ms - startMs) / spanMs }));
}

/**
 * the set's sound so far: the pi's loudness levels as mirrored bars, the same look as a
 * finished set's waveform, running from the left edge for as much of the set as they
 * cover (up to the pen, as they catch up). nothing but the baseline until the first
 * levels are in, or when the pi can't send them.
 *
 * @param {object} props
 * @param {DjLiveTrace | null} props.trace - the latest trace, null before it loads or if it can't.
 * @param {number} props.elapsedS - how long the set's been on.
 * @param {string} props.inset - its top and bottom placement classes.
 * @param {number | null} props.playedS - where the player's rewound to, its bars up to there red; null while live.
 * @returns {JSX.Element} the trace, covering the paper up to the pen.
 */
function SoundTrace({
  trace,
  elapsedS,
  inset,
  playedS,
}: {
  trace: DjLiveTrace | null;
  elapsedS: number;
  inset: string;
  playedS: number | null;
}) {
  const [boxRef, widthPx] = useElementWidth();
  const peaks = trace?.peaks ?? [];
  const coveredS = peaks.length * (trace?.interval_s ?? 0);
  const share = elapsedS > 0 ? Math.min(1, coveredS / elapsedS) : 0;
  const barCount = Math.min(peaks.length, Math.floor((widthPx * share) / BAR_PITCH_PX));
  const bars = barCount > 0 ? resamplePeaks(peaks, barCount) : [];
  const playedFraction = playedS !== null && coveredS > 0 ? Math.min(1, playedS / coveredS) : 0;

  return (
    <div ref={boxRef} className={`absolute left-0 ${inset}`} style={{ width: `${PEN_AT * PERCENT}%` }} aria-hidden="true">
      <span className="absolute inset-x-0 top-1/2 border-t border-den-ink" />
      {bars.length > 0 && (
        <WaveBars bars={bars} playedFraction={playedFraction} className="absolute inset-y-0 left-0 h-full" style={{ width: `${share * PERCENT}%` }} />
      )}
    </div>
  );
}

/**
 * one message pinned to the trace at its moment: a line down from it, the name, the text.
 * each sits in its own lane (FLAG_LANES) so neighbours don't collide.
 *
 * @param {object} props
 * @param {PlacedMessage} props.placed - the message and its spot.
 * @param {string} props.lane - its lane's placement class.
 * @param {boolean} props.phone - it's one of the few shown on phones too.
 * @returns {JSX.Element} the flag.
 */
function Flag({ placed, lane, phone }: { placed: PlacedMessage; lane: string; phone: boolean }) {
  const left = placed.at * PEN_AT;
  const flipped = left > FLAG_FLIP_AT;
  return (
    <div
      className={`absolute max-w-[min(13rem,45%)] ${lane} ${phone ? "" : "hidden sm:block"} ${
        flipped ? "-translate-x-full border-r pr-2 text-right" : "border-l pl-2"
      } border-den-ink`}
      style={{ left: `${left * PERCENT}%` }}
    >
      <span className="block bg-den-raised font-den-mono text-[10px] uppercase text-den-muted">{placed.message.nickname}</span>
      <span className="block bg-den-raised font-den-mono text-den-ink">{placed.message.content}</span>
    </div>
  );
}

/**
 * the set so far as a seek bar, over the paper up to the pen: click or drag to play from
 * there, hover to see how far behind live you'd be. while rewound a red playhead marks
 * where you are. a real range input lies over it, so keyboards and screen readers seek it.
 *
 * @param {object} props
 * @param {LiveSeek} props.seek - where the player is and what to do with a seek.
 * @param {number} props.elapsedS - how long the set's been on.
 * @returns {JSX.Element} the seek bar.
 */
function TraceSeek({ seek, elapsedS }: { seek: LiveSeek; elapsedS: number }) {
  const scrub = useScrub(seek.positionS ?? elapsedS, seek.onSeek);
  const hover = useHoverFraction();
  const playhead = elapsedS > 0 && scrub.value < elapsedS - AT_PEN_S ? scrub.value / elapsedS : null;
  const behind = (seconds: number) => `-${formatDuration(Math.max(0, elapsedS - seconds))}`;

  return (
    <div className="absolute inset-y-0 left-0" style={{ width: `${PEN_AT * PERCENT}%` }}>
      {playhead !== null && (
        <span className="den-pen pointer-events-none absolute inset-y-0 w-0.5 bg-den-accent" style={{ left: `${playhead * PERCENT}%` }} aria-hidden="true" />
      )}
      {hover.fraction !== null && (
        <span className="pointer-events-none absolute inset-y-0 w-px bg-den-accent/60" style={{ left: `${hover.fraction * PERCENT}%` }} aria-hidden="true">
          <span className="absolute left-1 top-3 bg-den-raised/90 px-1.5 py-0.5 font-den-mono text-[11px] tabular-nums text-den-accent-soft">
            {behind(hover.fraction * elapsedS)}
          </span>
        </span>
      )}
      <RangeOverlay
        value={scrub.value}
        max={elapsedS}
        onChange={scrub.move}
        onRelease={scrub.release}
        onPointerMove={hover.onPointerMove}
        onPointerLeave={hover.onPointerLeave}
        label="Play from earlier in the set"
        valueText={playhead === null ? "live" : `${behind(scrub.value)} behind live`}
      />
    </div>
  );
}

/**
 * the paper while the set's on: polls the set's loudness and the room's chat (only
 * mounted while live, so both are fetched the moment the stream's known to be on), and
 * draws the sound up to the pen with the chat as ticks along the top. on the monitor the
 * latest few messages are pinned on; in the room the trace sits higher and the stage (the
 * people, with their own chat bubbles) stands along the bottom instead. with seek, the set
 * so far is a seek bar (TraceSeek).
 *
 * @param {object} props
 * @param {string} props.room - the live room it's the set of.
 * @param {number} props.startMs - when the set started.
 * @param {number} props.nowMs - now, ticking.
 * @param {ReactNode} [props.stage] - the room's people, drawn over the paper.
 * @param {LiveSeek} [props.seek] - makes the set so far a seek bar.
 * @returns {JSX.Element} the paper.
 */
function TracingPaper({
  room,
  startMs,
  nowMs,
  stage,
  seek,
}: {
  room: string;
  startMs: number;
  nowMs: number;
  stage?: ReactNode;
  seek?: LiveSeek;
}) {
  const { data: trace } = useRoomPoll(fetchDjLiveTrace, room, TRACE_POLL_INTERVAL_MS);
  const { data: messages } = useRoomPoll(fetchDjChat, room, CHAT_POLL_INTERVAL_MS);
  const placed = placeMessages(messages ?? [], startMs, nowMs);
  // newest first, one per lane. the room's people say theirs in bubbles instead
  const flags = stage ? [] : placed.slice(-FLAG_LANES.length).reverse();
  const midline = stage ? MIDLINE_ROOM : MIDLINE_MONITOR;
  const elapsedS = (nowMs - startMs) / MS_PER_S;
  const rewound = seek !== undefined && seek.positionS !== null;

  return (
    <div className={`den-grid relative overflow-hidden ${stage ? "h-48 sm:h-56" : "h-52 sm:h-60"}`}>
      <SoundTrace
        trace={trace}
        elapsedS={elapsedS}
        inset={stage ? TRACE_INSET_ROOM : TRACE_INSET_MONITOR}
        playedS={seek?.positionS ?? null}
      />
      <div className="absolute left-0 top-0 h-2.5" style={{ width: `${PEN_AT * PERCENT}%` }} aria-hidden="true">
        {placed.map(({ message, at }) => (
          <span key={message.id} className="absolute top-0 h-full w-px bg-den-ink" style={{ left: `${at * PERCENT}%` }} />
        ))}
      </div>
      {/* the paper still to come, past the pen */}
      <span
        className={`absolute right-0 border-t border-dashed border-den-ink/40 ${midline}`}
        style={{ left: `${PEN_AT * PERCENT}%` }}
        aria-hidden="true"
      />
      {flags.map((flag, i) => (
        <Flag key={flag.message.id} placed={flag} lane={FLAG_LANES[i]} phone={i < FLAG_PHONE_COUNT} />
      ))}
      {seek && <TraceSeek seek={seek} elapsedS={elapsedS} />}
      {/* steps back while you're rewound, so the lit needle is where you are */}
      <span
        className={`den-pen absolute inset-y-0 w-px bg-den-accent ${rewound ? "opacity-35" : ""}`}
        style={{ left: `${PEN_AT * PERCENT}%` }}
        aria-hidden="true"
      >
        <span
          className={`absolute left-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-den-accent ring-[5px] ring-den-accent/20 ${midline}`}
        />
      </span>
      {stage}
    </div>
  );
}

/**
 * a live monitor's chart paper. while a room's stream is on, its set so far runs from the
 * left edge to the pen: its sound, measured by the pi as it streams (GET /dj/live/trace),
 * with a tick along the top for every one of the room's chat messages and the latest few
 * pinned on where they were said. the pen is "now", and the paper past it is still to
 * come. off air it says so and asks people to sign up for live alerts, the main thing to
 * do then.
 *
 * @param {object} props
 * @param {string | null} props.room - the live room it's the set of, null off air.
 * @param {number | null} props.startMs - when the set started, null when unknown.
 * @param {number} props.nowMs - now, ticking.
 * @returns {JSX.Element} the paper.
 */
export default function LiveTrace({ room, startMs, nowMs }: { room: string | null; startMs: number | null; nowMs: number }) {
  if (room !== null && startMs !== null) return <TracingPaper room={room} startMs={startMs} nowMs={nowMs} />;
  return (
    // grows rather than clips when the signup opens into its form
    <div className="relative overflow-hidden px-4 pb-10 pt-0 text-center">
      <div className={`${styles.dial} -mx-4`} aria-hidden="true" />
      <span className="den-pen absolute inset-y-0 left-[16%] hidden sm:block" aria-hidden="true" />
      <p className="mt-2 flex justify-center">
        <SegmentText text="Off air" className="h-12 sm:h-16" />
      </p>
      <p className="mt-5 text-balance font-den-mono text-den-muted">
        Leave your email and you&apos;ll hear the moment the decks are on.
      </p>
      <div className="mx-auto mt-5 flex w-full max-w-md justify-center text-left">
        <AlertSignup prominent className="w-full sm:w-auto" />
      </div>
    </div>
  );
}

/**
 * a live room's stage while its set's on: the set's trace so far, raised up a bit to
 * leave the room's people the floor (they can stand over its bottom edge), and a seek bar
 * for playing it from earlier on.
 *
 * @param {object} props
 * @param {string} props.room - the live room.
 * @param {number} props.startMs - when the set started.
 * @param {number} props.nowMs - now, ticking.
 * @param {LiveSeek} props.seek - where the player is, and playing from a spot.
 * @param {ReactNode} props.children - the people.
 * @returns {JSX.Element} the stage.
 */
export function LiveRoomStage({
  room,
  startMs,
  nowMs,
  seek,
  children,
}: {
  room: string;
  startMs: number;
  nowMs: number;
  seek: LiveSeek;
  children: ReactNode;
}) {
  return <TracingPaper room={room} startMs={startMs} nowMs={nowMs} stage={children} seek={seek} />;
}

/** how far across the pen sits, for the axis under the paper. */
export const LIVE_PEN_AT = PEN_AT;
