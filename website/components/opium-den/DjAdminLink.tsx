"use client";

import Link from "next/link";
import { ADMIN_TOKEN_STORAGE_KEY } from "@/app/admin/adminApi";
import { DJ_ADMIN_PATH } from "@/app/opium-den/djApi";
import { useAdminAuth } from "@/lib/useAdminAuth";

/**
 * the way into the dj admin, only shown while this browser's signed in as the admin
 * (/admin's login). everyone else sees nothing.
 *
 * @returns {JSX.Element | null} the link, or nothing.
 */
export default function DjAdminLink() {
  const { isAdmin, ready } = useAdminAuth(ADMIN_TOKEN_STORAGE_KEY);
  if (!ready || !isAdmin) return null;
  return (
    <Link href={DJ_ADMIN_PATH} className="text-den-accent transition-colors hover:text-den-accent-soft">
      DJ admin &rarr;
    </Link>
  );
}
