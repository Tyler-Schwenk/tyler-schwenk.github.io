"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ADMIN_TOKEN_STORAGE_KEY, AdminFetchContext, createAdminFetch } from "@/app/admin/adminApi";
import DjSetsTab from "@/app/admin/DjSetsTab";
import LoginScreen from "@/app/admin/LoginScreen";
import { UiLookProvider } from "@/app/admin/ui";
import { BOOTH_PATH, LIVE_SECTION_PATH } from "@/app/opium-den/djApi";
import { useAdminAuth } from "@/lib/useAdminAuth";

/**
 * tyler's dj admin (opiumden.live/admin): the set on air, live alerts, djs, the
 * room's chat and pictures, and every recorded set, as the admin page's cards drawn in
 * the den's look (UiLookProvider). it's on the admin's own login (the same email
 * and password as /admin, signed in separately on this site); anyone else gets the login form, and
 * the backend turns away anything but the admin's token anyway. see
 * website/docs/OPIUM_DEN.md.
 *
 * @returns {JSX.Element} the page's content.
 */
export default function DjAdmin() {
  const { token, ready, login, logout } = useAdminAuth(ADMIN_TOKEN_STORAGE_KEY);
  const adminFetch = useMemo(() => (token ? createAdminFetch(token, logout) : null), [token, logout]);

  return (
    <UiLookProvider value="den">
      <main className="mx-auto w-full max-w-5xl px-4 pb-16 pt-24 sm:px-8 sm:pt-28">
        <div className="flex justify-between border-b border-den-ink pb-2.5 font-den-mono text-[11px] uppercase">
          <Link href={LIVE_SECTION_PATH} className="transition-colors hover:text-den-accent-soft">
            &larr; Live from the den
          </Link>
          <Link href={BOOTH_PATH} className="transition-colors hover:text-den-accent-soft">
            Your booth &rarr;
          </Link>
        </div>
        <h1 className="mt-10 text-[2.5rem] font-extrabold leading-none tracking-[-0.045em] sm:text-6xl">
          DJ admin<span className="text-den-accent">.</span>
        </h1>
        {adminFetch && (
          <button
            type="button"
            onClick={logout}
            className="mt-4 font-den-mono text-[11px] uppercase text-den-muted transition-colors hover:text-den-accent-soft"
          >
            Log out
          </button>
        )}

        {ready && (
          <div className="mt-8">
            {adminFetch ? (
              <AdminFetchContext.Provider value={adminFetch}>
                <DjSetsTab />
              </AdminFetchContext.Provider>
            ) : (
              <LoginScreen login={login} title="DJ admin" fullScreen={false} />
            )}
          </div>
        )}
      </main>
    </UiLookProvider>
  );
}
