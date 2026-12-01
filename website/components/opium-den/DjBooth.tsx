"use client";

import type { ReactNode } from "react";
import { djLiveTrackId, djSetTrack, type DjLiveStream } from "@/app/opium-den/djApi";
import { useDjSetTraces } from "@/components/opium-den/useDjSetTraces";
import { useDjStream } from "@/components/opium-den/useDjStream";
import AlertSignup from "./AlertSignup";
import { useDenPlayer, useDenRoom } from "./DenPlayerProvider";
import GuestDjsSection from "./GuestDjsSection";
import LiveHero from "./LiveHero";
import SetList from "./SetList";

/**
 * the live section's booth: the page's intro, a live monitor for each dj on air (each the
 * way into their own live room; one off-air monitor when nobody's on), the djs (each
 * linking to their page, with the way in for new ones), then every past set with the
 * section's stats, filterable by dj. off air the monitor itself
 * asks people to sign up for live alerts; while live, the small signup link sits under it.
 * it plays through the site's shared player (DenPlayerProvider), so starting a set stops
 * the stream and vice versa, and the player bar follows you around the site. only people
 * in the live room can listen live, so listen takes you there first if you're not in. see
 * website/docs/OPIUM_DEN.md.
 *
 * @param {object} props
 * @param {ReactNode} props.intro - the page's title and blurb, rendered on the server.
 * @returns {JSX.Element} the booth.
 */
export default function DjBooth({ intro }: { intro: ReactNode }) {
  const { status, sets, error } = useDjStream();
  const traces = useDjSetTraces(sets);
  const player = useDenPlayer();
  const room = useDenRoom();
  const streams = status?.streams ?? [];
  // shown on the monitor only before the first answer: after that the monitors are the news
  const statusError = status ? null : error;
  const isCurrent = (stream: DjLiveStream) => player.track?.id === djLiveTrackId(stream.room);

  return (
    <>
      <div className="mb-9 mt-10 sm:mt-12">{intro}</div>

      {streams.length === 0 ? (
        <LiveHero stream={null} error={statusError} playing={false} loading={false} onToggle={() => undefined} />
      ) : (
        <div className="space-y-3">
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
      )}
      {streams.length > 0 && <AlertSignup djId={streams[0].dj?.id ?? null} className="mt-3" />}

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
