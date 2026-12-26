"use client";

import { useEffect } from "react";
import { djLiveTrackId, djSetTrack, type DjLiveStream } from "@/app/opium-den/djApi";
import { useDjSetTraces } from "@/components/opium-den/useDjSetTraces";
import { useDjStream } from "@/components/opium-den/useDjStream";
import AlertSignup from "./AlertSignup";
import { useDenPlayer, useDenRoom } from "./DenPlayerProvider";
import DisplayHero from "./DisplayHero";
import GuestDjsSection from "./GuestDjsSection";
import DisplaySection from "./DisplaySection";
import LiveHero from "./LiveHero";
import ReplayHero from "./ReplayHero";
import SetList from "./SetList";

/**
 * the live section's booth: the page's title and meters, a live monitor for each dj on air (each the
 * way into their own live room; when nobody's on, a past set replaying as if it were on,
 * see ReplayHero), the artists (each linking to their page, with the way in for new
 * ones), then the archive of every past set, filterable by artist. the replay's monitor asks people to sign up for live
 * alerts; while live, the small signup link sits under it.
 * it plays through the site's shared player (DenPlayerProvider), so starting a set stops
 * the stream and vice versa, and the player bar follows you around the site. only people
 * in the live room can listen live, so listen takes you there first if you're not in. see
 * website/docs/OPIUM_DEN.md.
 *
 * @returns {JSX.Element} the booth.
 */
export default function DjBooth() {
  const { status, sets, error } = useDjStream();
  const traces = useDjSetTraces(sets);
  const player = useDenPlayer();
  const room = useDenRoom();
  const streams = status?.streams ?? [];
  // shown on the monitor only before the first answer: after that the monitors are the news
  const statusError = status ? null : error;
  const showReplay = streams.length === 0 && sets !== null && sets.length > 0;
  // the pi can't be reached, or there's nothing recorded to replay
  const showOffAir = streams.length === 0 && !showReplay && (status !== null || error !== null);
  const loaded = sets !== null;
  // a link to a section (/#archive) lands before the sets are in, so there's nothing to scroll to yet
  useEffect(() => {
    if (loaded) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, [loaded]);
  const isCurrent = (stream: DjLiveStream) => player.track?.id === djLiveTrackId(stream.room);

  return (
    <>
      <DisplayHero live={streams.length > 0} playing={player.playing} />

      <div>
        {!status && !error && (
          <DisplaySection name="Tuner">
            <p className="min-h-60 font-den-mono text-xs text-den-muted">tuning in...</p>
          </DisplaySection>
        )}
        {showReplay && <ReplayHero sets={sets} traces={traces} />}
        {showOffAir && <LiveHero stream={null} error={statusError} playing={false} loading={false} onToggle={() => undefined} />}
        {streams.map((stream) => (
          <LiveHero
            key={stream.room}
            stream={stream}
            error={null}
            playing={isCurrent(stream) && player.playing}
            loading={isCurrent(stream) && player.loading}
            onToggle={() => (isCurrent(stream) && player.playing ? player.pause() : room.listenLive(stream))}
          />
        ))}
      </div>
      {streams.length > 0 && <AlertSignup djId={streams[0].dj?.id ?? null} className="mt-4" />}

      <GuestDjsSection />

      {sets && (
        <SetList
          sets={sets}
          traces={traces}
          currentId={player.track?.id ?? null}
          playing={player.playing}
          loading={player.loading}
          positionS={player.currentTimeS}
          onToggle={(set) => player.toggle(djSetTrack(set))}
          onSeek={(set, seconds) => player.play(djSetTrack(set), seconds)}
        />
      )}
    </>
  );
}
