"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { ADMIN_TOKEN_STORAGE_KEY, AdminFetchContext, createAdminFetch, useAdminData } from "@/app/admin/adminApi";
import { GuestAlertsPanel } from "@/app/admin/DjAlertsPanel";
import { DjSetList, OnAirCard, useDjSets } from "@/app/admin/DjSetsTab";
import { Card, Muted, UiLookProvider } from "@/app/admin/ui";
import {
  BOOTH_GUIDE_PATH,
  BOOTH_PATH,
  BOOTH_RESET_PARAM,
  DJ_ADMIN_PATH,
  DJ_GUEST_LOGIN_PATH,
  DJ_GUEST_ME_PATH,
  LIVE_SECTION_PATH,
  djByline,
  djOwnPhotoUrl,
  djProfilePath,
  djsOn,
  fetchDjStatus,
  isDjOn,
  liveRoomPath,
  type DjGuestMe,
  type DjLiveStream,
  type DjStreamStatus,
} from "@/app/opium-den/djApi";
import { useAdminAuth } from "@/lib/useAdminAuth";
import { usePoll, usePollTask } from "@/lib/usePoll";
import { DEN_LINK_CLASS, DenTabs, tabPanelProps, type DenTab } from "./DenForm";
import GuestAccountCard from "./GuestAccountCard";
import GuestEntry from "./GuestEntry";
import GuestProfileCard from "./GuestProfileCard";
import GuestSetup from "./GuestSetup";

// its own key, so a dj login and the admin login on one browser don't trip over each other
export const GUEST_TOKEN_STORAGE_KEY = "djGuestToken";
// often enough to spot going on air without sitting on refresh
const STATUS_POLL_INTERVAL_MS = 10000;
const EXPIRED_NOTICE = "Your login ran out. Log in again to get back to your booth.";

/** the booth's sections, once logged in. */
type BoothTab = "setup" | "live" | "sets" | "page" | "account";

/** the query param holding the picked section, so a refresh or a shared link keeps it. */
const BOOTH_TAB_PARAM = "tab";
const SETUP_TAB: DenTab<BoothTab> = { id: "setup", label: "Setup" };
const TABS_ID = "booth";

/**
 * which section the url asks for, if there is one by that name.
 *
 * @param {string | null} value - the ?tab= value.
 * @param {DenTab<BoothTab>[]} tabs - the sections there are.
 * @param {BoothTab} fallback - the one to open on otherwise.
 * @returns {BoothTab} the section.
 */
function tabFromQuery(value: string | null, tabs: DenTab<BoothTab>[], fallback: BoothTab): BoothTab {
  return tabs.find((tab) => tab.id === value)?.id ?? fallback;
}

/**
 * the top of every booth page: back to the live section, the guide, the heading, and
 * whatever the page puts under it.
 *
 * @param {object} props
 * @param {ReactNode} [props.children] - what goes under the heading.
 * @returns {JSX.Element} the header.
 */
function BoothHeader({ children }: { children?: ReactNode }) {
  return (
    <>
      <div className="flex justify-between border-b border-den-ink pb-2.5 font-den-mono text-[11px] uppercase">
        <Link href={LIVE_SECTION_PATH} className="transition-colors hover:text-den-accent-soft">
          &larr; Live from the den
        </Link>
        <Link href={BOOTH_GUIDE_PATH} className="transition-colors hover:text-den-accent-soft">
          Setup guide &rarr;
        </Link>
      </div>
      <h1 className="mt-10 text-[2.5rem] font-extrabold leading-none tracking-[-0.045em] sm:text-6xl">
        DJ booth<span className="text-den-accent">.</span>
      </h1>
      {children}
    </>
  );
}

/**
 * who's logged in, at the top of their booth: photo, name, handle, whether they're on air,
 * and the links they'll want (their page, tyler's dj admin, log out).
 *
 * @param {object} props
 * @param {DjGuestMe} props.me - the dj.
 * @param {boolean} props.onAir - whether it's their set that's live.
 * @param {boolean} props.asAdmin - it's tyler, on the admin login.
 * @param {() => void} props.onLogout - logs out.
 * @returns {JSX.Element} the strip.
 */
function BoothIdentity({ me, onAir, asAdmin, onLogout }: { me: DjGuestMe; onAir: boolean; asAdmin: boolean; onLogout: () => void }) {
  const photoUrl = djOwnPhotoUrl(me);
  return (
    <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-4">
      <div className="flex min-w-0 items-center gap-3">
        {photoUrl === null ? (
          <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-den-ink text-lg font-bold text-den-bg">
            {me.name.charAt(0).toUpperCase()}
          </span>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photoUrl} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover" />
        )}
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold leading-tight">{me.name}</p>
          <p className="flex items-center gap-2 font-den-mono text-[11px] uppercase text-den-muted">
            <span>@{me.handle}</span>
            {onAir && (
              <span className="flex items-center gap-1.5 text-den-accent-soft">
                <span className="den-rec-blink h-1.5 w-1.5 rounded-full bg-den-accent" aria-hidden="true" />
                On air
              </span>
            )}
          </p>
        </div>
      </div>
      <nav aria-label="Your links" className="flex flex-wrap items-center gap-x-5 gap-y-2 font-den-mono text-[11px] uppercase sm:ml-auto">
        {!me.is_waiting && (
          <Link href={djProfilePath(me.handle)} className={DEN_LINK_CLASS}>
            View your page &rarr;
          </Link>
        )}
        {asAdmin && (
          <Link href={DJ_ADMIN_PATH} className={DEN_LINK_CLASS}>
            DJ admin &rarr;
          </Link>
        )}
        <button type="button" onClick={onLogout} className="text-den-muted transition-colors hover:text-den-accent-soft">
          Log out
        </button>
      </nav>
    </div>
  );
}

/**
 * this dj's own live stream, if they're on air.
 *
 * @param {DjStreamStatus} status - latest status.
 * @param {DjGuestMe} me - the dj.
 * @returns {DjLiveStream | null} their stream, or null when they're off air.
 */
function ownStream(status: DjStreamStatus, me: DjGuestMe): DjLiveStream | null {
  return status.streams.find((stream) => stream.dj?.id === me.id) ?? null;
}

/**
 * where things stand: you're on, you've been added to someone's live set, others are on (several djs can be at once, so that's no
 * reason to wait), or nobody is.
 *
 * @param {object} props
 * @param {DjStreamStatus | null} props.status - latest status, null before the first answer.
 * @param {DjGuestMe} props.me - the dj.
 * @returns {JSX.Element} the card.
 */
function StatusCard({ status, me }: { status: DjStreamStatus | null; me: DjGuestMe }) {
  if (!status) return <Muted>Checking whether anyone&apos;s on air...</Muted>;

  const mine = ownStream(status, me);
  if (mine) {
    return (
      <Card className="mb-4 border-l-4 border-den-accent p-4 text-sm">
        <p className="font-semibold text-den-accent-soft">You&apos;re on air.</p>
        <p className="mt-1 text-den-muted">
          It&apos;s recording, and people can listen in{" "}
          <Link href={liveRoomPath(mine.room)} className="text-den-ink underline">
            your live room
          </Link>
          . Give it a cover, add anyone playing with you, and send an alert below.
        </p>
      </Card>
    );
  }

  const joined = status.streams.find((stream) => isDjOn(stream, me.id));
  if (joined) {
    return (
      <Card className="mb-4 border-l-4 border-den-accent p-4 text-sm">
        <p className="font-semibold text-den-accent-soft">You&apos;re on air in {joined.dj?.name ?? "someone"}&apos;s set.</p>
        <p className="mt-1 text-den-muted">
          They added you, so it&apos;s on your page too once it ends. People can listen in{" "}
          <Link href={liveRoomPath(joined.room)} className="text-den-ink underline">
            the live room
          </Link>
          .
        </p>
      </Card>
    );
  }

  if (status.live) {
    const who = status.streams.map((stream) => djByline(stream) ?? "Someone").join(" and ");
    const severalOn = status.streams.length > 1 || djsOn(status.streams[0]).length > 1;
    return (
      <Card className="mb-4 p-4 text-sm">
        <p className="font-semibold text-den-ink">{who} {severalOn ? "are" : "is"} on air right now.</p>
        <p className="mt-1 text-den-muted">
          You can go on too: you get your own live room next to theirs. Play something and butt goes live on its own.
        </p>
      </Card>
    );
  }

  return (
    <Card className="mb-4 p-4 text-sm">
      <p className="font-semibold text-den-ink">Off air.</p>
      <p className="mt-1 text-den-muted">Play something and butt goes live on its own; this page shows it within a few seconds.</p>
    </Card>
  );
}

/**
 * tyler's stream, in place of the setup: his butt sends to /live with icecast's own
 * password, so there's no invite, mount or stream password here to hand out.
 *
 * @returns {JSX.Element} the card.
 */
function AdminStreamCard() {
  return (
    <Card className="mb-4 p-4 text-sm">
      <h2 className="font-semibold text-den-ink">Your stream</h2>
      <p className="mt-1 text-den-muted">
        You stream to <span className="font-den-mono text-den-ink">/live</span> with icecast&apos;s own password (in{" "}
        <span className="font-den-mono text-den-ink">pi/services/dj-stream/.env</span>), so there&apos;s nothing to set up here.
        Whatever plays on /live is yours.
      </p>
    </Card>
  );
}

/**
 * where a waiting dj stands, above their tabs.
 *
 * @param {object} props
 * @param {DjGuestMe} props.me - the dj.
 * @returns {JSX.Element} the banner.
 */
function WaitingBanner({ me }: { me: DjGuestMe }) {
  return (
    <div role="status" className="mt-8 border border-den-accent bg-den-raised p-5">
      <p className="text-lg font-semibold">You&apos;ve got an account. Next, Tyler lets you in.</p>
      <p className="mt-2 text-den-muted">
        {me.email ? (
          <>
            You&apos;ll get an email at <span className="text-den-ink">{me.email}</span> when he does.
          </>
        ) : (
          "Check back here to see when he does."
        )}{" "}
        Meanwhile you can fill in your page and get a head start on setup. Nothing here is public yet.
      </p>
    </div>
  );
}

/**
 * everything once they're logged in: who they are, then sections as tabs (the url's ?tab=
 * keeps the picked one): the setup checklist (the first one until they've a set of their
 * own), going live (on air or not, the live set's cover and alert), their sets, their
 * public page, and their account (email, password, log out). while they're waiting on
 * tyler there's a banner saying so, and only setup, page and account. every section stays
 * mounted while hidden, so an unsaved page edit survives flipping tabs. until their first
 * set it keeps checking for being approved, butt connecting and the set landing. the
 * cards are the DJ admin page's, in the den's look. for tyler (the admin login) it's the
 * same, plus a link to the dj admin, and without setup or a password to change: his is
 * the admin's.
 *
 * @param {object} props
 * @param {() => void} props.onLogout - logs out.
 * @param {boolean} props.asAdmin - it's tyler, on the admin login.
 * @returns {JSX.Element} the booth.
 */
function Booth({ onLogout, asAdmin }: { onLogout: () => void; asAdmin: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const profile = useAdminData<DjGuestMe>(DJ_GUEST_ME_PATH, "couldn't load your profile");
  const sets = useDjSets();
  const { data: status } = usePoll(fetchDjStatus, STATUS_POLL_INTERVAL_MS);
  const me = profile.data;
  const onAir = Boolean(me && status && ownStream(status, me));
  const replaceMe = (updated: DjGuestMe) => profile.setData(() => updated);
  const setCount = me ? (sets.data?.filter((set) => isDjOn(set, me.id)).length ?? null) : null;
  // a set someone added them to doesn't mean their own stream's set up
  const hasOwnSet = Boolean(me && sets.data?.some((set) => set.dj?.id === me.id));
  const played = onAir || hasOwnSet;
  const settingUp = Boolean(me && !me.is_admin_dj && !hasOwnSet);
  usePollTask(
    () => {
      if (!settingUp) return;
      profile.reload();
      sets.reload();
    },
    STATUS_POLL_INTERVAL_MS,
    settingUp,
    false
  );

  const liveTabs: DenTab<BoothTab>[] = [
    { id: "live", label: "Go live" },
    { id: "sets", label: setCount === null ? "Your sets" : `Your sets (${setCount})` },
  ];
  const tabs: DenTab<BoothTab>[] = [
    ...(settingUp ? [SETUP_TAB] : []),
    ...(me?.is_waiting ? [] : liveTabs),
    { id: "page", label: "Your page" },
    ...(settingUp || me?.is_admin_dj ? [] : [SETUP_TAB]),
    { id: "account", label: "Account" },
  ];
  const tab = tabFromQuery(searchParams.get(BOOTH_TAB_PARAM), tabs, tabs[0].id);
  const pickTab = (next: BoothTab) => router.replace(`${BOOTH_PATH}?${BOOTH_TAB_PARAM}=${next}`, { scroll: false });
  // back to the bare address, so the way in doesn't open on a stale ?tab=
  const logOut = () => {
    router.replace(BOOTH_PATH, { scroll: false });
    onLogout();
  };
  const panel = (id: BoothTab) => ({ ...tabPanelProps(TABS_ID, id), hidden: tab !== id, className: "pt-6 focus:outline-none" });

  // whether they've played decides which tab they land on, so it waits for that too
  if (!me || (!sets.data && !sets.error)) {
    return (
      <BoothHeader>
        <Muted>{profile.error ?? "Loading your booth..."}</Muted>
      </BoothHeader>
    );
  }

  return (
    <>
      <BoothHeader>
        <BoothIdentity me={me} onAir={onAir} asAdmin={asAdmin} onLogout={logOut} />
      </BoothHeader>

      {me.is_waiting && <WaitingBanner me={me} />}

      <DenTabs tabs={tabs} value={tab} onChange={pickTab} idPrefix={TABS_ID} label="Your booth" className="mt-10" />

      {!me.is_admin_dj && (
        <div {...panel("setup")}>
          <GuestSetup me={me} played={played} onChange={replaceMe} onShowPage={() => pickTab("page")} />
        </div>
      )}
      {!me.is_waiting && (
        <>
          <div {...panel("live")}>
            <StatusCard status={status} me={me} />
            <OnAirCard guestId={me.id} />
            {played && <GuestAlertsPanel name={me.name} onAir={onAir} onLabelledSet={sets.reload} />}
            {me.is_admin_dj && <AdminStreamCard />}
          </div>
          <div {...panel("sets")}>
            <DjSetList sets={sets} guestId={me.id} />
          </div>
        </>
      )}
      <div {...panel("page")}>
        <GuestProfileCard me={me} onChange={replaceMe} />
      </div>
      <div {...panel("account")}>
        <GuestAccountCard me={me} onChange={replaceMe} onLogout={logOut} />
      </div>
    </>
  );
}

/**
 * the dj booth (/opium-den/live/booth): the way in (log in or make an account;
 * GuestEntry), then their booth. signed in as the admin (the
 * /admin login), it's tyler's own booth, his dj profile being the admin account's. tyler
 * approves requests from the DJ admin page. the on air card, alerts and set list are the
 * DJ admin page's pieces, which send this page's login. a login that runs out mid-visit
 * lands back on the way in, saying so. a password reset link (?reset=) opens the way in on
 * setting a new password, logged in or not. see website/docs/OPIUM_DEN.md and
 * pi/docs/services/dj-stream.md#djs.
 *
 * @returns {JSX.Element} the booth page.
 */
export default function GuestBooth() {
  const dj = useAdminAuth(GUEST_TOKEN_STORAGE_KEY, DJ_GUEST_LOGIN_PATH);
  const admin = useAdminAuth(ADMIN_TOKEN_STORAGE_KEY);
  const [notice, setNotice] = useState<string | null>(null);
  // a reset email's link shows setting a new password even in a browser that's logged in
  const resetting = useSearchParams().has(BOOTH_RESET_PARAM);
  // the admin's login wins: tyler's booth is his admin account's dj profile
  const active = admin.token ? admin : dj;
  const { token, logout } = active;
  const expire = useCallback(() => {
    setNotice(EXPIRED_NOTICE);
    logout();
  }, [logout]);
  const adminFetch = useMemo(() => (token ? createAdminFetch(token, expire) : null), [token, expire]);
  const ready = dj.ready && admin.ready;
  const logIn = (newToken: string) => {
    setNotice(null);
    dj.storeToken(newToken);
  };

  return (
    <UiLookProvider value="den">
      <main className="mx-auto w-full max-w-5xl px-4 pb-16 pt-24 sm:px-8 sm:pt-28">
        {ready && (!adminFetch || resetting) && (
          <BoothHeader>
            <GuestEntry onToken={logIn} notice={notice} />
          </BoothHeader>
        )}
        {ready && adminFetch && !resetting && (
          <AdminFetchContext.Provider value={adminFetch}>
            <Booth onLogout={logout} asAdmin={Boolean(admin.token)} />
          </AdminFetchContext.Provider>
        )}
      </main>
    </UiLookProvider>
  );
}
