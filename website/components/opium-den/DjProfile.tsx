"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback } from "react";
import {
  djGuestPhotoUrl,
  djSetTrack,
  fetchDjProfile,
  LIVE_SECTION_PATH,
  type DjGuestProfile,
} from "@/app/opium-den/djApi";
import { usePoll } from "@/lib/usePoll";
import { useDjSetTraces } from "@/components/opium-den/useDjSetTraces";
import { useDenPlayer } from "./DenPlayerProvider";
import SetArt from "./SetArt";
import styles from "./hifi.module.css";
import SetList from "./SetList";

// a guest's page changes when they edit it or a set ends, so a slow poll is plenty
const PROFILE_POLL_INTERVAL_MS = 60000;

/**
 * a guest dj's header: their photo, name, bio and links.
 *
 * @param {object} props
 * @param {DjGuestProfile} props.profile - their page.
 * @returns {JSX.Element} the header.
 */
function ProfileHeader({ profile }: { profile: DjGuestProfile }) {
  const photo = profile.photo_id === null ? null : djGuestPhotoUrl(profile.id, profile.photo_id);
  return (
    <header className="mt-10 grid gap-6 sm:mt-12 sm:grid-cols-[11rem_minmax(0,1fr)] sm:items-end sm:gap-8">
      <SetArt src={photo} alt={profile.name} className="aspect-square h-auto w-40 sm:w-44" />
      <div className="min-w-0">
        <p className="font-den-mono text-[11px] uppercase text-den-muted">artist</p>
        <h1 className={`${styles.heading} mt-2 break-words text-3xl leading-tight sm:text-5xl`}>
          {profile.name}
          <span className="text-den-accent">.</span>
        </h1>
        {profile.bio && (
          <p className="mt-5 max-w-xl whitespace-pre-line text-base leading-relaxed text-den-muted sm:text-[17px]">
            {profile.bio}
          </p>
        )}
        {profile.links.length > 0 && (
          <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 font-den-mono text-[11px] uppercase">
            {profile.links.map((link) => (
              <li key={link.url}>
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="border-b border-den-accent transition-colors hover:text-den-accent-soft"
                >
                  {link.label} &#8599;
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </header>
  );
}

/**
 * a guest dj's public page (opiumden.live/dj?name=<handle>): their photo, name, bio and
 * links, then every set they've played, drawn to scale like the live section's list and
 * playing through the site's shared player. their name links here from their sets and
 * the live monitor. a static page reading the query on the client, so new djs need no
 * rebuild. see website/docs/OPIUM_DEN.md.
 *
 * @returns {JSX.Element} the page.
 */
export default function DjProfile() {
  const handle = useSearchParams().get("name") ?? "";
  const fetcher = useCallback(() => fetchDjProfile(handle), [handle]);
  const { data: profile, error } = usePoll(fetcher, PROFILE_POLL_INTERVAL_MS);
  const traces = useDjSetTraces(profile?.sets ?? null);
  const player = useDenPlayer();

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-24 sm:px-8 sm:pt-28">
      <div className="flex justify-between border-b border-den-ink pb-2.5 font-den-mono text-[11px] uppercase">
        <Link href={LIVE_SECTION_PATH} className="transition-colors hover:text-den-accent-soft">
          &larr; Live from the den
        </Link>
      </div>

      {!handle && <p className="mt-10 text-den-muted">no artist picked. the link should end in ?name= and their handle.</p>}
      {handle && !profile && <p className="mt-10 text-den-muted">{error ?? "loading..."}</p>}
      {profile && (
        <>
          <ProfileHeader profile={profile} />
          <SetList
            sets={profile.sets}
            traces={traces}
            currentId={player.track?.id ?? null}
            playing={player.playing}
            loading={player.loading}
            positionS={player.currentTimeS}
            onToggle={(set) => player.toggle(djSetTrack(set))}
            onSeek={(set, seconds) => player.play(djSetTrack(set), seconds)}
            heading="Sets"
            showDj={false}
          />
        </>
      )}
    </main>
  );
}
