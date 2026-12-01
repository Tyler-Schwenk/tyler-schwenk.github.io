"use client";

import Link from "next/link";
import { djByline, djLiveThumbUrl, liveRoomPath, type DjLiveStream } from "@/app/opium-den/djApi";
import LiveStatus from "./LiveStatus";
import SetArt from "./SetArt";

// what a room with no dj profile (tyler's /live before he has one) is called
const UNNAMED_ROOM = "The den";

/**
 * live rooms to go into, one row each: the set's cover (or the dj's photo), the dj, and
 * how long they've been on and who's listening. the whole row's the link. for the live
 * room page when several djs are on at once: as the way to pick one, or under a room to
 * say who else is live.
 *
 * @param {object} props
 * @param {string} props.title - the list's heading, like "Also live".
 * @param {DjLiveStream[]} props.streams - the rooms to list.
 * @param {string} [props.className] - spacing classes.
 * @returns {JSX.Element} the list.
 */
export default function LiveRoomList({ title, streams, className = "" }: { title: string; streams: DjLiveStream[]; className?: string }) {
  return (
    <section className={className}>
      <h2 className="font-den-mono text-[11px] uppercase text-den-muted">{title}</h2>
      <ul className="mt-2 space-y-2">
        {streams.map((stream) => (
          <li key={stream.room}>
            <Link
              href={liveRoomPath(stream.room)}
              className="group flex items-center gap-3 border border-den-ink bg-den-raised p-3 shadow-[inset_3px_0_0_var(--color-den-accent)] transition-colors hover:bg-den-bg"
            >
              <SetArt src={djLiveThumbUrl(stream)} className="h-10 w-10 shrink-0" />
              <div className="min-w-0 flex-1">
                <span className="block truncate font-extrabold tracking-[-0.02em] transition-colors group-hover:text-den-accent-soft">
                  {djByline(stream.dj) ?? UNNAMED_ROOM}
                </span>
                <LiveStatus streams={[stream]} className="text-[11px]" />
              </div>
              <span className="shrink-0 text-den-accent transition-transform group-hover:translate-x-1" aria-hidden="true">
                &rarr;
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
