"use client";

import Link from "next/link";
import { formatDate, formatDuration } from "@/app/admin/format";
import { ARCHIVE_SECTION_ID, djSetPagePath, djSetThumbUrl, djSetTitle, djSetTrack, djSetTrackId, djsOn, type DjSet } from "@/app/opium-den/djApi";
import type { DjSetTrace } from "@/components/opium-den/useDjSetTraces";
import { useNow } from "@/lib/useNow";
import AlertSignup from "./AlertSignup";
import { useDenPlayer } from "./DenPlayerProvider";
import DisplaySection from "./DisplaySection";
import DjLinks from "./DjLinks";
import styles from "./hifi.module.css";
import { PauseIcon, PlayIcon, SpinnerIcon } from "./playerIcons";
import { replayAfter, replayAt } from "./replayRotation";
import SegmentText from "./SegmentText";
import SetArt from "./SetArt";
import type { FollowWith } from "./useAudioPlayer";
import Waveform from "./Waveform";

const CLOCK_TICK_MS = 1000;

/**
 * the monitor while nobody's live: a past set already partway through, moving along with
 * the clock like a radio station (replayAt), and marked as a replay. listen joins it where
 * it's up to, and the next set comes on by itself when it ends, on any page. seeking the
 * waveform plays from there instead, and the monitor follows the player while it's playing.
 *
 * @param {object} props
 * @param {DjSet[]} props.sets - the public sets.
 * @param {Record<number, DjSetTrace>} props.traces - their waveforms and chat, by set id.
 * @returns {JSX.Element | null} the monitor, null with no sets.
 */
export default function ReplayHero({ sets, traces }: { sets: DjSet[]; traces: Record<number, DjSetTrace> }) {
  const player = useDenPlayer();
  const replay = replayAt(sets, useNow(CLOCK_TICK_MS));
  if (!replay) return null;

  // skipping around can put the player on a different set than the clock
  const tunedIn = player.playing && player.following ? sets.find((other) => djSetTrackId(other.id) === player.track?.id) : undefined;
  const set = tunedIn ?? replay.set;
  const trace = traces[set.id];
  const playing = player.playing && player.track?.id === djSetTrackId(set.id);
  const loading = playing && player.loading;
  const positionS = playing && !loading ? player.currentTimeS : replay.positionS;
  const cover = djSetThumbUrl(set);
  const followWith: FollowWith = (endedTrackId) => {
    const ended = sets.find((other) => djSetTrackId(other.id) === endedTrackId);
    const next = ended && replayAfter(sets, ended.id, Date.now());
    return next ? { track: djSetTrack(next.set), startAtS: next.positionS } : null;
  };

  return (
    <DisplaySection name="Tuner" className={styles.amber}>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          {cover && <SetArt src={cover} className="h-12 w-12" />}
          <div className="min-w-0 font-den-mono text-[11px]">
            <p className="flex flex-wrap gap-x-4 gap-y-1 uppercase">
              <span className="font-medium">Replay, not live</span>
              {djsOn(set).length > 0 && (
                <span>
                  artist <DjLinks credits={set} className="font-medium" />
                </span>
              )}
              <span className="text-den-muted">recorded {formatDate(set.started_at)}</span>
            </p>
            <Link
              href={djSetPagePath(set.id)}
              className={`${styles.heading} mt-1 block break-words text-[0.875rem] leading-snug transition-colors hover:text-den-accent-soft`}
            >
              {djSetTitle(set)}
            </Link>
          </div>
        </div>
        <SegmentText text={formatDuration(positionS)} className="h-10 sm:h-12" />
      </div>

      <Waveform
        peaks={trace?.peaks ?? null}
        loading={!trace?.peaks && !trace?.peaksFailed}
        durationS={set.duration_s}
        positionS={positionS}
        messages={trace?.messages ?? []}
        onSeek={(seconds) => player.play(djSetTrack(set), seconds, followWith)}
      />

      <div className="-ml-1.5 mt-5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => (playing ? player.pause() : player.play(djSetTrack(set), replay.positionS, followWith))}
          aria-label={playing ? "Pause the replay" : "Play the replay"}
          className={`${styles.tag} ${styles.tagRed} flex-1 sm:flex-none`}
        >
          {loading ? <SpinnerIcon className="h-4 w-4" /> : playing ? <PauseIcon className="h-4 w-4" /> : <PlayIcon className="h-4 w-4" />}
          {playing ? "Pause" : "Listen"}
        </button>
        <a href={`#${ARCHIVE_SECTION_ID}`} className={`${styles.tag} flex-1 sm:flex-none`}>
          Archive
        </a>
        <AlertSignup prominent className="w-full sm:w-auto" />
      </div>
    </DisplaySection>
  );
}
