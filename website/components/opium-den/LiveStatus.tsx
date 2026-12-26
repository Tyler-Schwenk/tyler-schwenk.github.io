"use client";

import { formatElapsed, parseBackendTime } from "@/app/admin/format";
import { djByline, type DjLiveStream } from "@/app/opium-den/djApi";

const OFF_AIR_NOTE = "streams here whenever i'm practicing on the decks";
// what a dj without a profile (tyler's /live before he has one) is called when several are on
const UNNAMED_DJ = "someone";

/**
 * how long the stream's been on.
 *
 * @param {string | null} startedAt - when butt connected, naive UTC.
 * @returns {string} like "on air for 23 min", or "" if the start's unknown.
 */
function onAirFor(startedAt: string | null): string {
  if (!startedAt) return "";
  const started = parseBackendTime(startedAt);
  if (Number.isNaN(started.getTime())) return "";
  return `on air for ${formatElapsed(Date.now() - started.getTime())}`;
}

/**
 * how many are listening, once anyone is.
 *
 * @param {number} listeners - the count.
 * @returns {string} like "3 listening", or "".
 */
function listeningNote(listeners: number): string {
  return listeners > 0 ? `${listeners} listening` : "";
}

/**
 * what follows "live now" or "off air": who's on, how long and who's listening, or when
 * it streams. one dj on gets how long they've been on; several get named together, with
 * everyone listening across their rooms. the listener count only shows once someone's
 * actually tuned in.
 *
 * @param {DjLiveStream[]} streams - the live streams, none off air.
 * @returns {string} the details, maybe "".
 */
export function liveDetails(streams: DjLiveStream[]): string {
  if (streams.length === 0) return OFF_AIR_NOTE;
  if (streams.length === 1) {
    const [stream] = streams;
    const byline = djByline(stream);
    return [byline && `${byline} on the decks`, onAirFor(stream.started_at), listeningNote(stream.listeners)]
      .filter(Boolean)
      .join(" · ");
  }
  const names = streams.map((stream) => djByline(stream) ?? UNNAMED_DJ).join(", ");
  const listeners = streams.reduce((total, stream) => total + stream.listeners, 0);
  return [`${streams.length} rooms live: ${names}`, listeningNote(listeners)].filter(Boolean).join(" · ");
}

/**
 * the "live now" / "off air" line with its dot, blinking like a recorder's lamp while
 * it's live. set in mono, like the rest of the den's readouts.
 *
 * @param {object} props
 * @param {DjLiveStream[]} props.streams - the live streams it's about, none off air (or before the first answer).
 * @param {boolean} [props.offAirNote] - off air, say when it streams.
 * @param {string} [props.className] - spacing and size classes.
 * @returns {JSX.Element} the status line.
 */
export default function LiveStatus({
  streams,
  offAirNote = true,
  className = "text-xs",
}: {
  streams: DjLiveStream[];
  offAirNote?: boolean;
  className?: string;
}) {
  const live = streams.length > 0;
  const details = live || offAirNote ? liveDetails(streams) : "";
  return (
    <p className={`flex items-start gap-2 font-den-mono text-den-muted ${className}`}>
      {live ? (
        <span className="den-rec-blink mt-[0.4em] h-2 w-2 shrink-0 rounded-full bg-den-accent" aria-hidden="true" />
      ) : (
        <span className="mt-[0.4em] h-2 w-2 shrink-0 rounded-full bg-den-faint" aria-hidden="true" />
      )}
      <span className="min-w-0">
        <span className={`uppercase ${live ? "font-medium text-den-accent-soft" : "text-den-ink"}`}>{live ? "Live now" : "Off air"}</span>
        {details && <span> · {details}</span>}
      </span>
    </p>
  );
}
