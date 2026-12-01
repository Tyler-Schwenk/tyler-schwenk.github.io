"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  ADMIN_TOKEN_STORAGE_KEY,
  adminRequest,
  AdminFetchContext,
  createAdminFetch,
  errorMessage,
  jsonBody,
  useAdminData,
  useAdminFetch,
} from "@/app/admin/adminApi";
import { GuestAlertsPanel } from "@/app/admin/DjAlertsPanel";
import { DjSetList, OnAirCard, useDjSets } from "@/app/admin/DjSetsTab";
import { Button, Card, Field, FlashMessage, Muted, UiLookProvider, useFlash, useInputClass } from "@/app/admin/ui";
import {
  DJ_GUEST_PASSWORD_MIN_LENGTH,
  DJ_GUEST_LOGIN_PATH,
  DJ_GUESTS_PATH,
  djProfilePath,
  fetchDjStatus,
  BOOTH_GUIDE_PATH,
  DJ_ADMIN_PATH,
  LIVE_ROOM_PATH,
  LIVE_SECTION_PATH,
  type DjGuestMe,
  type DjStreamStatus,
} from "@/app/opium-den/djApi";
import { useAdminAuth } from "@/lib/useAdminAuth";
import { usePoll } from "@/lib/usePoll";
import GuestEntry from "./GuestEntry";
import GuestOnboardingTrack from "./GuestOnboardingTrack";
import GuestProfileCard from "./GuestProfileCard";
import GuestStreamCard from "./GuestStreamCard";

// its own key, so a dj login and the admin login on one browser don't trip over each other
const GUEST_TOKEN_STORAGE_KEY = "djGuestToken";
const ME_PATH = `${DJ_GUESTS_PATH}/me`;
const PASSWORD_PATH = `${ME_PATH}/password`;
// often enough to spot going on air without sitting on refresh
const STATUS_POLL_INTERVAL_MS = 10000;
// onboarding track stages the booth can tell apart (see GuestOnboardingTrack)
const INVITE_STAGE = 1;
const CONNECT_STAGE = 2;

/**
 * the top of every booth page: back to the live section, the guide, the heading, and
 * whatever the page puts beside it (their name and log out).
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
        Guest DJ booth<span className="text-den-accent">.</span>
      </h1>
      {children}
    </>
  );
}

/**
 * where things stand: you're on, someone else is on, or nobody is.
 *
 * @param {object} props
 * @param {DjStreamStatus | null} props.status - latest status, null before the first answer.
 * @param {DjGuestMe} props.me - the guest.
 * @returns {JSX.Element} the card.
 */
function StatusCard({ status, me }: { status: DjStreamStatus | null; me: DjGuestMe }) {
  if (!status) return <Muted>Checking whether anyone&apos;s on air...</Muted>;

  if (status.live && status.dj?.id === me.id) {
    return (
      <Card className="mb-4 border-den-accent p-3 text-sm">
        <p className="font-semibold text-den-accent-soft">You&apos;re on air.</p>
        <p className="mt-1 text-den-muted">
          It&apos;s recording, and people can listen in the{" "}
          <Link href={LIVE_ROOM_PATH} className="text-den-ink underline">
            live room
          </Link>
          . Give it a cover and send an alert below.
        </p>
      </Card>
    );
  }

  if (status.live) {
    const who = status.dj?.name ?? "Someone";
    return (
      <Card className="mb-4 p-3 text-sm">
        <p className="font-semibold text-den-ink">{who}&apos;s on air right now.</p>
        <p className="mt-1 text-den-muted">
          One dj at a time. butt can&apos;t connect until they stop, and it keeps trying, so you go on as soon as they&apos;re done.
        </p>
      </Card>
    );
  }

  return (
    <Card className="mb-4 p-3 text-sm">
      <p className="font-semibold text-den-ink">Off air.</p>
      <p className="mt-1 text-den-muted">Play something and butt goes live on its own; this page shows it within a few seconds.</p>
    </Card>
  );
}

/**
 * the onboarding track for a guest who hasn't played yet: waiting on the shared tailscale
 * invite being set, or on their own setup. once they've a set or are on air they're done, and it
 * goes. the booth can't see whether tailscale and butt are set up, so with an invite in
 * hand it sits on joining the network and says what's left.
 *
 * @param {object} props
 * @param {DjGuestMe} props.me - the guest.
 * @param {boolean} props.played - whether they've a set or are on air.
 * @returns {JSX.Element | null} the track, or nothing once they've played.
 */
function BoothOnboarding({ me, played }: { me: DjGuestMe; played: boolean }) {
  // tyler's streams from the den itself, so there's no setup to walk him through
  if (played || me.is_admin_dj) return null;
  if (!me.tailscale_invite_url) {
    return (
      <GuestOnboardingTrack
        current={INVITE_STAGE}
        note={
          <>
            You&apos;re in. The Tailscale invite to the den&apos;s server isn&apos;t set up yet; Tyler&apos;s on it, and
            it shows under &quot;Your stream&quot; once it is. Meanwhile, the guide&apos;s step 2 (getting your sound
            into butt) doesn&apos;t need it.
          </>
        }
      />
    );
  }
  return (
    <GuestOnboardingTrack
      current={CONNECT_STAGE}
      note={
        <>
          Your invite&apos;s ready. Accept it, set up butt with the settings under &quot;Your stream&quot;, and play
          something: this goes away once your first set&apos;s in. The{" "}
          <Link href={BOOTH_GUIDE_PATH} className="border-b border-den-accent text-den-ink transition-colors hover:text-den-accent-soft">
            setup guide
          </Link>{" "}
          walks through it.
        </>
      }
    />
  );
}

/**
 * changing their login password: the current one, then the new one twice. a forgotten
 * one gets reset by tyler from the DJ admin page instead.
 *
 * @returns {JSX.Element} the card.
 */
function PasswordCard() {
  const inputClass = useInputClass();
  const adminFetch = useAdminFetch();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [saving, setSaving] = useState(false);
  const [flash, showFlash] = useFlash();
  const problem =
    next && next.length < DJ_GUEST_PASSWORD_MIN_LENGTH
      ? `At least ${DJ_GUEST_PASSWORD_MIN_LENGTH} characters.`
      : again && again !== next
        ? "The new ones don't match."
        : null;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!current || !next || problem || next !== again) return;
    setSaving(true);
    try {
      await adminRequest(
        adminFetch,
        PASSWORD_PATH,
        "couldn't change your password",
        jsonBody("PUT", { current_password: current, new_password: next })
      );
      setCurrent("");
      setNext("");
      setAgain("");
      showFlash("success", "Password changed. Use the new one next time you log in.");
    } catch (err) {
      showFlash("error", errorMessage(err));
    }
    setSaving(false);
  };

  return (
    <Card className="mb-4 p-3">
      <details>
        <summary className="cursor-pointer text-sm font-semibold text-den-ink">Change your login password</summary>
        <form onSubmit={save} className="mt-3 flex flex-col gap-3">
          <Field label="Current password" htmlFor="guest-current-password">
            <input
              id="guest-current-password"
              type="password"
              autoComplete="current-password"
              className={inputClass}
              value={current}
              onChange={(event) => setCurrent(event.target.value)}
            />
          </Field>
          <Field label="New password" htmlFor="guest-new-password">
            <input
              id="guest-new-password"
              type="password"
              autoComplete="new-password"
              className={inputClass}
              value={next}
              onChange={(event) => setNext(event.target.value)}
            />
          </Field>
          <Field label="New password again" htmlFor="guest-new-password-again">
            <input
              id="guest-new-password-again"
              type="password"
              autoComplete="new-password"
              className={inputClass}
              value={again}
              onChange={(event) => setAgain(event.target.value)}
            />
          </Field>
          {problem && <Muted>{problem}</Muted>}
          <Button
            type="submit"
            size="sm"
            variant="primary"
            className="self-end"
            disabled={saving || !current || !next || next !== again || problem !== null}
          >
            {saving ? "Changing..." : "Change password"}
          </Button>
        </form>
        <p className="mt-2 text-xs text-den-faint">Forgot it? Ask Tyler, he can reset it.</p>
        <FlashMessage flash={flash} />
      </details>
    </Card>
  );
}

/**
 * everything once they're logged in: the den's header with their name, then the console
 * (the DJ admin page's cards, in the den's look): on air or not, their stream setup, the live set's cover
 * and alert, their page, their password, and their sets. for tyler (the admin login) it's
 * the same, plus a link to the dj admin, and without the password card: his is the admin's.
 *
 * @param {object} props
 * @param {() => void} props.onLogout - logs out.
 * @param {boolean} props.asAdmin - it's tyler, on the admin login.
 * @returns {JSX.Element} the booth.
 */
function Booth({ onLogout, asAdmin }: { onLogout: () => void; asAdmin: boolean }) {
  const profile = useAdminData<DjGuestMe>(ME_PATH, "couldn't load your profile");
  const sets = useDjSets();
  const { data: status } = usePoll(fetchDjStatus, STATUS_POLL_INTERVAL_MS);
  const me = profile.data;
  const onAir = Boolean(me && status?.live && status.dj?.id === me.id);
  const replaceMe = (updated: DjGuestMe) => profile.setData(() => updated);
  const hasSet = Boolean(me && sets.data?.some((set) => set.dj?.id === me.id));

  return (
    <>
      <BoothHeader>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 font-den-mono text-[11px] uppercase">
          {me && (
            <Link href={djProfilePath(me.handle)} className="border-b border-den-accent transition-colors hover:text-den-accent-soft">
              {me.name}&apos;s page &rarr;
            </Link>
          )}
          {asAdmin && (
            <Link href={DJ_ADMIN_PATH} className="border-b border-den-accent transition-colors hover:text-den-accent-soft">
              DJ admin &rarr;
            </Link>
          )}
          <button type="button" onClick={onLogout} className="text-den-muted transition-colors hover:text-den-accent-soft">
            Log out
          </button>
        </div>
      </BoothHeader>

      {me && sets.data && <BoothOnboarding me={me} played={hasSet || onAir} />}

      <div className="mt-8">
        {!me && <Muted>{profile.error ?? "Loading your profile..."}</Muted>}
        {me && (
          <>
            <StatusCard status={status} me={me} />
            <GuestStreamCard me={me} onChange={replaceMe} />
            <OnAirCard guestId={me.id} />
            <GuestAlertsPanel name={me.name} onAir={onAir} onLabelledSet={sets.reload} />
            <GuestProfileCard me={me} onChange={replaceMe} />
            {!asAdmin && <PasswordCard />}
            <h2 className="mb-3 mt-10 text-2xl font-bold tracking-tight">Your sets</h2>
            <DjSetList sets={sets} guestId={me.id} />
          </>
        )}
      </div>
    </>
  );
}

/**
 * the dj booth (/opium-den/live/booth): the way in (log in, ask to join, or where a
 * waiting request stands; GuestEntry), then their booth. signed in as the admin (the
 * /admin login), it's tyler's own booth, his dj profile being the admin account's. tyler
 * approves requests from the DJ admin page. the on air card, alerts and set list are the
 * DJ admin page's pieces, which send this page's login. see website/docs/OPIUM_DEN.md and
 * pi/docs/services/dj-stream.md#djs.
 *
 * @returns {JSX.Element} the booth page.
 */
export default function GuestBooth() {
  const dj = useAdminAuth(GUEST_TOKEN_STORAGE_KEY, DJ_GUEST_LOGIN_PATH);
  const admin = useAdminAuth(ADMIN_TOKEN_STORAGE_KEY);
  // the admin's login wins: tyler's booth is his admin account's dj profile
  const active = admin.token ? admin : dj;
  const { token, logout } = active;
  const adminFetch = useMemo(() => (token ? createAdminFetch(token, logout) : null), [token, logout]);
  const ready = dj.ready && admin.ready;

  return (
    <UiLookProvider value="den">
      <main className="mx-auto w-full max-w-5xl px-4 pb-16 pt-24 sm:px-8 sm:pt-28">
        {ready && !adminFetch && (
          <BoothHeader>
            <GuestEntry onToken={dj.storeToken} />
          </BoothHeader>
        )}
        {ready && adminFetch && (
          <AdminFetchContext.Provider value={adminFetch}>
            <Booth onLogout={logout} asAdmin={Boolean(admin.token)} />
          </AdminFetchContext.Provider>
        )}
      </main>
    </UiLookProvider>
  );
}
