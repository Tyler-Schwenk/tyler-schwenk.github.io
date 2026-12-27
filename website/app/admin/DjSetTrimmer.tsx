"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { djSetTrack, djSetTrimPath, djSetWaveformPath, type DjSet, type DjSetWaveform } from "@/app/opium-den/djApi";
import { useDenPlayer } from "@/components/opium-den/DenPlayerProvider";
import { PauseIcon, PlayIcon, SpinnerIcon } from "@/components/opium-den/playerIcons";
import { RangeOverlay } from "@/components/opium-den/SliderBar";
import { placeholderPeaks, resamplePeaks } from "@/components/opium-den/wavePeaks";
import { BAR_PITCH_PX, percentAt, useElementWidth, WaveBars } from "@/components/opium-den/Waveform";
import { useScrub } from "@/lib/useScrub";
import { adminRequest, errorMessage, jsonBody, useAdminData, useAdminFetch } from "./adminApi";
import { formatDuration } from "./format";
import { Button } from "./ui";

// the backend's MIN_SET_DURATION_S: anything shorter would've been thrown away as a bump
const MIN_KEPT_S = 120;
// hearing the end starts this long before the cut, so you hear what runs into it
const END_PREVIEW_LEAD_S = 10;
// arrow keys move a handle this far, shift+arrow the big step
const HANDLE_STEP_S = 1;
const HANDLE_BIG_STEP_S = 10;
// the backend gets the cut to a tenth of a second, plenty for a set
const TENTHS_PER_S = 10;
const PERCENT = 100;

type Edge = "start" | "end";

/**
 * rounds a time to a tenth of a second, for sending.
 *
 * @param {number} seconds - the time.
 * @returns {number} rounded.
 */
function toTenths(seconds: number): number {
  return Math.round(seconds * TENTHS_PER_S) / TENTHS_PER_S;
}

/**
 * Trimming a recorded set: its waveform with a handle at each end to drag in, the parts
 * being cut dimmed, and the site's player to listen while picking. Letting go of a handle
 * plays from it (the start handle from the new start, the end handle up to the new end
 * and stops there), tapping the waveform plays from there, and "Start here" / "End here"
 * put a handle where it's playing. Trimming is for good, so it asks first.
 * @param props.set - The set, finished.
 * @param props.onTrimmed - Called with the set once it's trimmed.
 * @param props.onCancel - Closes it without trimming.
 * @param props.onError - Called with what went wrong, for the list to show.
 */
export default function DjSetTrimmer({
  set,
  onTrimmed,
  onCancel,
  onError,
}: {
  set: DjSet;
  onTrimmed: (set: DjSet) => void;
  onCancel: () => void;
  onError: (message: string) => void;
}) {
  const adminFetch = useAdminFetch();
  const player = useDenPlayer();
  const waveform = useAdminData<DjSetWaveform>(djSetWaveformPath(set.id), "couldn't load the set's waveform");
  const [boxRef, widthPx] = useElementWidth();
  const durationS = set.duration_s;
  const [startS, setStartS] = useState(0);
  const [endS, setEndS] = useState(durationS);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  // where to pause, while hearing the end up to the cut
  const stopAtRef = useRef<number | null>(null);

  const track = djSetTrack(set);
  const current = player.track?.id === track.id;
  const positionS = current ? player.currentTimeS : null;
  const { playing, pause } = player;

  useEffect(() => {
    const stopAt = stopAtRef.current;
    if (stopAt === null || positionS === null || !playing || positionS < stopAt) return;
    stopAtRef.current = null;
    pause();
  }, [positionS, playing, pause]);

  const playFrom = (seconds: number, stopAt: number | null = null) => {
    stopAtRef.current = stopAt;
    player.play(track, seconds);
  };
  const scrub = useScrub(positionS ?? startS, (seconds) => playFrom(seconds));

  const clampEdge = (edge: Edge, seconds: number) =>
    edge === "start"
      ? Math.min(Math.max(0, seconds), endS - MIN_KEPT_S)
      : Math.max(Math.min(durationS, seconds), startS + MIN_KEPT_S);
  const moveEdge = (edge: Edge, seconds: number) => {
    const clamped = clampEdge(edge, seconds);
    if (edge === "start") setStartS(clamped);
    else setEndS(clamped);
    return clamped;
  };
  const hearEdge = (edge: Edge, seconds: number) => {
    if (edge === "start") playFrom(seconds);
    else playFrom(Math.max(startS, seconds - END_PREVIEW_LEAD_S), seconds);
  };

  const secondsAt = (clientX: number) => {
    const box = boxRef.current?.getBoundingClientRect();
    if (!box || box.width === 0) return 0;
    return ((clientX - box.left) / box.width) * durationS;
  };
  const dragHandlers = (edge: Edge) => ({
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => event.currentTarget.setPointerCapture(event.pointerId),
    onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) moveEdge(edge, secondsAt(event.clientX));
    },
    onPointerUp: (event: PointerEvent<HTMLDivElement>) => hearEdge(edge, moveEdge(edge, secondsAt(event.clientX))),
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
      const step = event.shiftKey ? HANDLE_BIG_STEP_S : HANDLE_STEP_S;
      const at = edge === "start" ? startS : endS;
      if (event.key === "ArrowLeft") moveEdge(edge, at - step);
      else if (event.key === "ArrowRight") moveEdge(edge, at + step);
      else if (event.key === "Enter" || event.key === " ") hearEdge(edge, at);
      else return;
      event.preventDefault();
    },
  });

  const save = async () => {
    setSaving(true);
    try {
      const trimmed = await adminRequest<DjSet>(
        adminFetch,
        djSetTrimPath(set.id),
        "couldn't trim the set",
        jsonBody("POST", { start_s: toTenths(startS), end_s: toTenths(endS) })
      );
      // the mp3 under the player's just changed, so let it load the new one next time
      if (current) player.stop();
      if (trimmed) onTrimmed(trimmed);
    } catch (err) {
      onError(errorMessage(err));
      setConfirming(false);
    }
    setSaving(false);
  };

  const barCount = Math.floor(widthPx / BAR_PITCH_PX);
  const peaks = waveform.data?.peaks ?? null;
  const bars = barCount > 0 ? resamplePeaks(peaks ?? placeholderPeaks(barCount), barCount) : [];
  const unchanged = startS === 0 && endS === durationS;
  const playIcon =
    current && player.loading ? (
      <SpinnerIcon className="h-4 w-4" />
    ) : current && playing ? (
      <PauseIcon className="h-4 w-4" />
    ) : (
      <PlayIcon className="h-4 w-4" />
    );

  return (
    <div className="flex flex-col gap-3 border-t border-den-line pt-3">
      <div ref={boxRef} className="relative h-20 select-none">
        <WaveBars
          bars={bars}
          playedFraction={positionS === null ? 0 : percentAt(positionS, durationS) / PERCENT}
          placeholder={!peaks}
          className={`absolute inset-0 h-full w-full ${!peaks && !waveform.error ? "animate-pulse" : ""}`}
        />
        <div className="pointer-events-none absolute inset-y-0 left-0 bg-den-raised/80" style={{ width: `${percentAt(startS, durationS)}%` }} />
        <div className="pointer-events-none absolute inset-y-0 right-0 bg-den-raised/80" style={{ width: `${PERCENT - percentAt(endS, durationS)}%` }} />
        {positionS !== null && (
          <div className="pointer-events-none absolute inset-y-0 w-px bg-den-ink" style={{ left: `${percentAt(scrub.value, durationS)}%` }} />
        )}
        <RangeOverlay
          value={scrub.value}
          max={durationS}
          onChange={scrub.move}
          onRelease={scrub.release}
          label="Play from"
          valueText={`${formatDuration(scrub.value)} of ${formatDuration(durationS)}`}
        />
        {(["start", "end"] as const).map((edge) => {
          const at = edge === "start" ? startS : endS;
          return (
            <div
              key={edge}
              role="slider"
              tabIndex={0}
              aria-label={edge === "start" ? "Trim start" : "Trim end"}
              aria-valuemin={0}
              aria-valuemax={durationS}
              aria-valuenow={Math.round(at)}
              aria-valuetext={formatDuration(at)}
              {...dragHandlers(edge)}
              className="group absolute inset-y-0 z-10 flex w-6 -translate-x-1/2 cursor-ew-resize touch-none justify-center outline-none"
              style={{ left: `${percentAt(at, durationS)}%` }}
            >
              <span className="h-full w-0.5 bg-den-accent" />
              <span className="absolute top-1/2 h-8 w-3 -translate-y-1/2 rounded-sm bg-den-accent group-focus-visible:ring-2 group-focus-visible:ring-den-ink" />
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <button
          type="button"
          onClick={() => (current && playing ? pause() : playFrom(positionS ?? startS))}
          aria-label={current && playing ? "Pause" : "Play"}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-den-accent text-white transition hover:brightness-110 active:scale-95"
        >
          {playIcon}
        </button>
        <span className="font-den-mono tabular-nums text-den-muted">
          {positionS === null ? "--:--" : formatDuration(positionS)}
        </span>
        <Button size="sm" onClick={() => positionS !== null && moveEdge("start", positionS)} disabled={positionS === null}>
          Start here
        </Button>
        <Button size="sm" onClick={() => positionS !== null && moveEdge("end", positionS)} disabled={positionS === null}>
          End here
        </Button>
        <Button size="sm" variant="quiet" onClick={() => hearEdge("start", startS)}>
          Hear start
        </Button>
        <Button size="sm" variant="quiet" onClick={() => hearEdge("end", endS)}>
          Hear end
        </Button>
      </div>

      <p className="text-xs text-den-muted">
        Keeping <span className="font-den-mono tabular-nums text-den-ink">{formatDuration(startS)}</span> to{" "}
        <span className="font-den-mono tabular-nums text-den-ink">{formatDuration(endS)}</span>,{" "}
        {formatDuration(endS - startS)} of {formatDuration(durationS)}. Drag the red handles in; letting go plays from there.
        {waveform.error && ` (${waveform.error}, the handles still work.)`}
      </p>

      {confirming ? (
        <div role="group" aria-label="Confirm trim" className="flex flex-wrap items-center gap-2 text-xs">
          <span className="min-w-0 flex-1 text-den-accent-soft">
            Cut {formatDuration(startS)} off the start and {formatDuration(durationS - endS)} off the end for good? Chat
            from those parts goes from the replay too.
          </span>
          <Button size="sm" variant="quiet" onClick={() => setConfirming(false)} disabled={saving}>
            Back
          </Button>
          <Button size="sm" variant="danger" onClick={save} disabled={saving}>
            {saving ? "Trimming..." : "Trim it"}
          </Button>
        </div>
      ) : (
        <div className="flex items-center justify-end gap-2">
          <Button size="sm" variant="quiet" onClick={onCancel}>
            Cancel
          </Button>
          <Button size="sm" variant="primary" onClick={() => setConfirming(true)} disabled={unchanged}>
            Trim
          </Button>
        </div>
      )}
    </div>
  );
}
