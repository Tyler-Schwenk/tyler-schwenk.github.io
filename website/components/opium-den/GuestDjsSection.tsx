"use client";

import Link from "next/link";
import { ADMIN_TOKEN_STORAGE_KEY } from "@/app/admin/adminApi";
import { ARTISTS_SECTION_ID, djGuestPhotoUrl, djProfilePath, fetchDjProfiles, BOOTH_PATH } from "@/app/opium-den/djApi";
import { useAdminAuth } from "@/lib/useAdminAuth";
import { usePoll } from "@/lib/usePoll";
import { GUEST_TOKEN_STORAGE_KEY } from "./GuestBooth";
import DisplaySection from "./DisplaySection";
import styles from "./hifi.module.css";
import SegmentText from "./SegmentText";
import SetArt from "./SetArt";

// the list only changes when tyler approves someone, so once in a while is plenty
const GUEST_LIST_POLL_INTERVAL_MS = 300000;

/**
 * the live section's artists: every dj who plays here, tyler included (each linking to their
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
    <DisplaySection
      id={ARTISTS_SECTION_ID}
      name="Artists"
      action={
        <Link href={BOOTH_PATH} className={styles.tag}>
          {loggedIn ? <>Your booth &rarr;</> : "Log in / Sign up"}
        </Link>
      }
    >
      {guests && guests.length > 0 && (
        <ul className="flex flex-wrap gap-x-12 gap-y-6">
          {guests.map((guest, i) => (
            <li key={guest.id}>
              <Link href={djProfilePath(guest.handle)} className={`${styles.label} ${styles.link} flex items-center gap-4`}>
                <SegmentText text={String(i + 1)} className="h-9" />
                <SetArt
                  src={guest.photo_id === null ? null : djGuestPhotoUrl(guest.id, guest.photo_id, true)}
                  className="h-12 w-12"
                />
                {guest.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </DisplaySection>
  );
}
