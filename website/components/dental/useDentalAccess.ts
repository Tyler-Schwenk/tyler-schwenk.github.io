"use client";

import { useEffect, useState } from "react";
import { ADMIN_TOKEN_STORAGE_KEY } from "@/app/admin/adminApi";
import type { DentalAccess } from "@/app/dental/dentalApi";
import { readShareToken } from "@/app/dental/dentalFormat";
import { useAdminAuth, type AdminAuth } from "@/lib/useAdminAuth";

/** how the dental page gets in, once that's known. */
export interface DentalAccessState {
  /** false until the url hash and the stored login have been read. */
  ready: boolean;
  /** the share link's token if the url has one, else the admin login if signed in, else null. */
  access: DentalAccess | null;
  /** the admin login, for signing in and the share link panel. */
  admin: AdminAuth;
}

/**
 * works out how the dental page reads the records: a share link's token in the url hash
 * wins (a dentist opening the link), otherwise the admin login (shared with /admin).
 *
 * @returns {DentalAccessState} the access to use, and the admin login.
 */
export function useDentalAccess(): DentalAccessState {
  const admin = useAdminAuth(ADMIN_TOKEN_STORAGE_KEY);
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [hashRead, setHashRead] = useState(false);

  useEffect(() => {
    // read after mount: the static html has no window, so reading during render would mismatch it
    const readHash = () => {
      setShareToken(readShareToken(window.location.hash));
      setHashRead(true);
    };
    readHash();
    window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
  }, []);

  let access: DentalAccess | null = null;
  if (shareToken) access = { kind: "share", token: shareToken };
  else if (admin.token) access = { kind: "admin", token: admin.token };

  return { ready: hashRead && admin.ready, access, admin };
}
