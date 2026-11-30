"use client";

import Link from "next/link";
import {
  djGuestPhotoUrl,
  djProfilePath,
  fetchDjProfiles,
  GUEST_AREA_PATH,
  GUEST_GUIDE_PATH,
  GUEST_JOIN_PATH,
} from "@/app/opium-den/djApi";
import { usePoll } from "@/lib/usePoll";
import SetArt from "./SetArt";

// the list only changes when tyler approves someone, so once in a while is plenty
const GUEST_LIST_POLL_INTERVAL_MS = 300000;
const LINK_CLASS = "border-b border-den-accent transition-colors hover:text-den-accent-soft";

/**
 * the live section's guest djs: everyone who's played here (each linking to their page),
 * and the way in for djs: ask to join, log in to the booth, or read the setup guide.
 * the list hides until there's someone on it; the links are always there.
 *
 * @returns {JSX.Element} the section.
 */
export default function GuestDjsSection() {
  const { data: guests } = usePoll(fetchDjProfiles, GUEST_LIST_POLL_INTERVAL_MS);

  return (
    <section className="mt-20">
      <h2 className="text-[2.5rem] font-extrabold leading-none tracking-[-0.045em] sm:text-[2.75rem]">Guest DJs</h2>
      {guests && guests.length > 0 && (
        <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-4">
          {guests.map((guest) => (
            <li key={guest.id}>
              <Link href={djProfilePath(guest.handle)} className="group flex items-center gap-3">
                <SetArt
                  src={guest.photo_id === null ? null : djGuestPhotoUrl(guest.id, guest.photo_id, true)}
                  className="h-12 w-12 rounded-full"
                />
                <span className="text-lg font-semibold tracking-tight transition-colors group-hover:text-den-accent-soft">
                  {guest.name}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-6 max-w-xl text-den-muted">
        DJ? You can stream into the den from your own decks, wherever you are, with your own page for your sets.
      </p>
      <p className="mt-4 flex flex-wrap gap-x-5 gap-y-2 font-den-mono text-[11px] uppercase">
        <Link href={GUEST_JOIN_PATH} className={LINK_CLASS}>
          Ask to join &rarr;
        </Link>
        <Link href={GUEST_AREA_PATH} className={LINK_CLASS}>
          DJ login &rarr;
        </Link>
        <Link href={GUEST_GUIDE_PATH} className={LINK_CLASS}>
          Setup guide &rarr;
        </Link>
      </p>
    </section>
  );
}
