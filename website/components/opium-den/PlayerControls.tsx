"use client";

import { formatDuration } from "@/app/admin/format";
import { liveEdgeS, livePositionS, SKIP_BACK_S, SKIP_FORWARD_S, type AudioPlayer } from "@/components/opium-den/useAudioPlayer";
import { useNow } from "@/lib/useNow";
import { useScrub } from "@/lib/useScrub";
import SliderBar from "./SliderBar";
import { CastIcon, MutedIcon, NextIcon, PauseIcon, PlayIcon, SkipIcon, SpinnerIcon, VolumeIcon } from "./playerIcons";

const VOLUME_STEP = 0.01;
// the live seek bar's clock: the edge creeps along a second at a time
const LIVE_CLOCK_TICK_MS = 1000;

/**
 * the round white play/pause.
 *
 * @param {object} props
 * @param {AudioPlayer} props.player - the shared player.
 * @returns {JSX.Element | null} the button, or nothing before anything's loaded.
 */
export function PlayPauseButton({ player }: { player: AudioPlayer }) {
  const { track, playing, loading } = player;
  if (!track) return null;
  return (
    <button
      type="button"
      onClick={() => player.toggle(track)}
      aria-label={playing ? "Pause" : "Play"}
      className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-den-accent text-white transition hover:scale-105 hover:brightness-110 active:scale-95"
    >
      {loading ? <SpinnerIcon /> : playing ? <PauseIcon /> : <PlayIcon />}
    </button>
  );
}

/** the next or previous song in the queue. */
export function NeighbourButton({ player, direction }: { player: AudioPlayer; direction: "previous" | "next" }) {
  const isLast = player.queue.at(-1)?.id === player.track?.id;
  return (
    <button
      type="button"
      onClick={player[direction]}
      disabled={direction === "next" && isLast}
      aria-label={direction === "next" ? "Next song" : "Previous song"}
      className="p-1 text-den-muted transition hover:text-den-ink active:scale-90 disabled:opacity-30"
    >
      <NextIcon className={`h-6 w-6 ${direction === "previous" ? "rotate-180" : ""}`} />
    </button>
  );
}

/**
 * jumps back or forward a fixed amount.
 *
 * @param {object} props
 * @param {AudioPlayer} props.player - the shared player.
 * @param {"back" | "forward"} props.direction - which way.
 * @param {string} [props.className] - extra classes, like padding for a bigger touch target.
 * @returns {JSX.Element} the button.
 */
export function SkipButton({
  player,
  direction,
  className = "",
}: {
  player: AudioPlayer;
  direction: "back" | "forward";
  className?: string;
}) {
  const seconds = direction === "back" ? SKIP_BACK_S : SKIP_FORWARD_S;
  const label = direction === "back" ? `Back ${seconds} seconds` : `Forward ${seconds} seconds`;
  return (
    <button
      type="button"
      onClick={() => player.seekBy(direction === "back" ? -seconds : seconds)}
      aria-label={label}
      className={`text-den-muted transition hover:text-den-ink active:scale-90 ${className}`}
    >
      <SkipIcon direction={direction} seconds={seconds} className="h-6 w-6" />
    </button>
  );
}

/**
 * the live stream's LIVE marker: a blinking red dot while it's playing live, and while
 * it's rewound, a button back to live.
 *
 * @param {object} props
 * @param {AudioPlayer} props.player - the shared player, with a live stream loaded.
 * @param {string} [props.className] - extra classes.
 * @returns {JSX.Element} the marker or button.
 */
export function GoLiveButton({ player, className = "" }: { player: AudioPlayer; className?: string }) {
  const live = !player.rewound;
  return (
    <button
      type="button"
      onClick={player.goLive}
      disabled={live}
      aria-label={live ? "Playing live" : "Back to live"}
      title={live ? "Playing live" : "Back to live"}
      className={`inline-flex shrink-0 items-center gap-1.5 font-den-mono text-[11px] font-medium uppercase transition-colors ${
        live ? "cursor-default text-den-accent-soft" : "text-den-faint hover:text-den-ink"
      } ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${live ? "den-rec-blink bg-den-accent" : "bg-den-faint"}`} aria-hidden="true" />
      {live ? "Live" : "Go live"}
    </button>
  );
}

/**
 * the live stream's seek bar: from the start of the set to now, full while it's playing
 * live. drag back to play from earlier on; the left says how long the set's been on, or
 * while rewound how far behind live it is. without a known start it's just the marker.
 *
 * @param {object} props
 * @param {AudioPlayer} props.player - the shared player, with a live stream loaded.
 * @returns {JSX.Element} the progress row.
 */
function LiveProgress({ player }: { player: AudioPlayer }) {
  const nowMs = useNow(LIVE_CLOCK_TICK_MS);
  const edge = player.track ? liveEdgeS(player.track, nowMs) : null;
  const position = livePositionS(player, nowMs);
  const scrub = useScrub(position ?? 0, player.seekTo);

  if (edge === null || position === null) {
    return (
      <div className="flex justify-center">
        <GoLiveButton player={player} />
      </div>
    );
  }
  const behind = formatDuration(Math.max(0, edge - scrub.value));
  return (
    <div className="flex items-center gap-2 font-den-mono text-[11px] tabular-nums text-den-faint">
      <span className="w-12 text-right">{player.rewound ? `-${behind}` : formatDuration(edge)}</span>
      <SliderBar
        value={scrub.value}
        max={edge}
        onChange={scrub.move}
        onRelease={scrub.release}
        needle
        label="Seek"
        valueText={player.rewound ? `${behind} behind live` : "live"}
        className="flex-1"
      />
      <span className="flex w-12">
        <GoLiveButton player={player} />
      </span>
    </div>
  );
}

/**
 * the seek bar with elapsed and total time, or for the live stream its own seek bar
 * (LiveProgress). dragging shows where you'll land and seeks once on release.
 *
 * @param {object} props
 * @param {AudioPlayer} props.player - the shared player.
 * @returns {JSX.Element} the progress row.
 */
export function PlayerProgress({ player }: { player: AudioPlayer }) {
  const scrub = useScrub(player.currentTimeS, player.seekTo);

  if (player.track?.live) return <LiveProgress player={player} />;

  const elapsed = formatDuration(scrub.value);
  const total = player.durationS > 0 ? formatDuration(player.durationS) : "--:--";
  return (
    <div className="flex items-center gap-2 font-den-mono text-[11px] tabular-nums text-den-faint">
      <span className="w-12 text-right">{elapsed}</span>
      <SliderBar
        value={scrub.value}
        max={player.durationS}
        onChange={scrub.move}
        onRelease={scrub.release}
        needle
        label="Seek"
        valueText={`${elapsed} of ${total}`}
        className="flex-1"
      />
      <span className="w-12">{total}</span>
    </div>
  );
}

/**
 * mute and a volume slider. desktop only in practice: phones ignore a page's volume and
 * use their own buttons.
 *
 * @param {object} props
 * @param {AudioPlayer} props.player - the shared player.
 * @param {string} [props.className] - layout classes, like hiding it on phones.
 * @returns {JSX.Element} the control.
 */
export function VolumeControl({ player, className = "" }: { player: AudioPlayer; className?: string }) {
  const shown = player.muted ? 0 : player.volume;
  return (
    <div className={`items-center gap-2 ${className}`}>
      <button
        type="button"
        onClick={player.toggleMute}
        aria-label={player.muted ? "Unmute" : "Mute"}
        className="text-den-muted transition hover:text-den-ink"
      >
        {shown === 0 ? <MutedIcon /> : <VolumeIcon />}
      </button>
      <SliderBar
        value={shown}
        max={1}
        step={VOLUME_STEP}
        onChange={player.setVolume}
        label="Volume"
        valueText={`${Math.round(shown * 100)}%`}
        className="w-28"
      />
    </div>
  );
}

/**
 * sends the audio to an AirPlay speaker or tv, or a Chromecast: opens the browser's own list.
 * only there when the browser's seen somewhere to send it.
 *
 * @param {object} props
 * @param {AudioPlayer} props.player - the shared player.
 * @param {string} [props.className] - extra classes, like padding for a bigger touch target.
 * @returns {JSX.Element | null} the button, or nothing without a target.
 */
export function CastButton({ player, className = "" }: { player: AudioPlayer; className?: string }) {
  if (!player.castAvailable) return null;
  return (
    <button
      type="button"
      onClick={player.pickCastTarget}
      aria-label="Play on a speaker or TV"
      title="Play on a speaker or TV"
      className={`text-den-muted transition hover:text-den-ink ${className}`}
    >
      <CastIcon />
    </button>
  );
}

/**
 * one line about the player when something's up: reconnecting after a dropped connection,
 * or why it couldn't play.
 *
 * @param {object} props
 * @param {AudioPlayer} props.player - the shared player.
 * @param {string} props.className - its look where it sits.
 * @returns {JSX.Element | null} the line, or nothing when all's well.
 */
export function PlayerNotice({ player, className }: { player: AudioPlayer; className: string }) {
  const notice = player.reconnecting ? "lost the connection, reconnecting..." : player.error;
  if (!notice) return null;
  return (
    <p className={className} role="status">
      {notice}
    </p>
  );
}
