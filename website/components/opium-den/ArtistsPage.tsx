"use client";

import Link from "next/link";
import { ADMIN_TOKEN_STORAGE_KEY } from "@/app/admin/adminApi";
import { BOOTH_PATH, djGuestPhotoUrl, djProfilePath, fetchDjProfiles, type DjGuest } from "@/app/opium-den/djApi";
import { useAdminAuth } from "@/lib/useAdminAuth";
import { usePoll } from "@/lib/usePoll";
import { GUEST_TOKEN_STORAGE_KEY } from "./GuestBooth";
import styles from "./hifi.module.css";
import SetArt from "./SetArt";

// the list only changes when tyler approves someone, so once in a while is plenty
const ARTISTS_POLL_INTERVAL_MS = 300000;

/** one artist: photo, name and bio, all linking to their page. */
function ArtistRow({ artist }: { artist: DjGuest }) {
  const photo = artist.photo_id === null ? null : djGuestPhotoUrl(artist.id, artist.photo_id, true);
  return (
    <li className="border-b border-den-line">
      <Link
        href={djProfilePath(artist.handle)}
        className="group grid grid-cols-[5rem_minmax(0,1fr)] items-start gap-5 py-8 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-8"
      >
        <SetArt src={photo} className="aspect-square h-auto w-full" />
        <div className="min-w-0">
          <h2 className={`${styles.heading} break-words text-lg leading-snug transition-colors group-hover:text-den-accent-soft sm:text-2xl`}>
            {artist.name}
          </h2>
          {artist.bio && <p className="mt-3 max-w-2xl whitespace-pre-line text-base text-den-muted">{artist.bio}</p>}
          <p className="mt-4 font-den-mono text-[11px] uppercase">Their sets &rarr;</p>
        </div>
      </Link>
    </li>
  );
}

/**
 * everyone who plays here, tyler included, each with their bio and linking to their page.
 * the booth's way in is up top: "Log in / Sign up", or "Your booth" for a browser that's
 * already logged in (as a dj or the admin).
 */
export default function ArtistsPage() {
  const { data: artists, error } = usePoll(fetchDjProfiles, ARTISTS_POLL_INTERVAL_MS);
  const dj = useAdminAuth(GUEST_TOKEN_STORAGE_KEY);
  const admin = useAdminAuth(ADMIN_TOKEN_STORAGE_KEY);
  const loggedIn = Boolean(dj.token || admin.token);

  return (
    <main className="mx-auto w-full max-w-5xl px-4 pb-16 pt-24 sm:px-8 sm:pt-28">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-den-ink pb-5">
        <h1 className="text-3xl leading-tight sm:text-5xl">Artists</h1>
        <Link href={BOOTH_PATH} className={styles.tag}>
          {loggedIn ? <>Your booth &rarr;</> : "Log in / Sign up"}
        </Link>
      </div>
      {artists ? (
        <ul>
          {artists.map((artist) => (
            <ArtistRow key={artist.id} artist={artist} />
          ))}
        </ul>
      ) : (
        <p className="mt-8 text-den-muted">{error ?? "loading..."}</p>
      )}
    </main>
  );
}
