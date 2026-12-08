"use client";

import Link from "next/link";
import { ADMIN_TOKEN_STORAGE_KEY } from "@/app/admin/adminApi";
import { djGuestPhotoUrl, djProfilePath, fetchDjProfiles, BOOTH_PATH } from "@/app/opium-den/djApi";
import { useAdminAuth } from "@/lib/useAdminAuth";
import { usePoll } from "@/lib/usePoll";
import { GUEST_TOKEN_STORAGE_KEY } from "./GuestBooth";
import SetArt from "./SetArt";

// the list only changes when tyler approves someone, so once in a while is plenty
const GUEST_LIST_POLL_INTERVAL_MS = 300000;

/**
 * the live section's djs: everyone who plays here, tyler included (each linking to their
 * page), with the booth's way in top right: "Log in / Sign up", or "Your booth" for a
 * browser that's already logged in (as a dj or the admin). the list hides until there's
 * someone on it.
 *
 * @returns {JSX.Element} the section.
 */
export default function GuestDjsSection() {
  const { data: guests } = usePoll(fetchDjProfiles, GUEST_LIST_POLL_INTERVAL_MS);
  const dj = useAdminAuth(GUEST_TOKEN_STORAGE_KEY);
  const admin = useAdminAuth(ADMIN_TOKEN_STORAGE_KEY);
  const loggedIn = Boolean(dj.token || admin.token);

  return (
    <section className="mt-20">
      <div className="flex items-end justify-between gap-4">
        <h2 className="text-[2.5rem] font-extrabold leading-none tracking-[-0.045em] sm:text-[2.75rem]">DJs</h2>
        <Link
          href={BOOTH_PATH}
          className="shrink-0 border border-den-ink px-3 py-2 font-den-mono text-[11px] uppercase transition-colors hover:border-den-accent hover:text-den-accent-soft"
        >
          {loggedIn ? <>Your booth &rarr;</> : "Log in / Sign up"}
        </Link>
      </div>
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
    </section>
  );
}
