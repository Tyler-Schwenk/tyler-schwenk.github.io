"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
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
import { Button, Card, Field, FlashMessage, INPUT_CLASS, Muted, useFlash } from "@/app/admin/ui";
import {
  DJ_GUEST_PASSWORD_MIN_LENGTH,
  DJ_GUESTS_PATH,
  djProfilePath,
  fetchDjStatus,
  GUEST_GUIDE_PATH,
  GUEST_JOIN_PATH,
  LIVE_ROOM_PATH,
  LIVE_SECTION_PATH,
  type DjGuestMe,
  type DjStreamStatus,
} from "@/app/opium-den/djApi";
import { useAdminAuth } from "@/lib/useAdminAuth";
import { usePoll } from "@/lib/usePoll";
import { DEN_INPUT_CLASS, DenButton, DenField } from "./DenForm";
import GuestProfileCard from "./GuestProfileCard";
import GuestStreamCard from "./GuestStreamCard";

// its own key, so a guest login and the admin login on one browser don't trip over each other
const GUEST_TOKEN_STORAGE_KEY = "djGuestToken";
const GUEST_LOGIN_PATH = `${DJ_GUESTS_PATH}/login`;
const ME_PATH = `${DJ_GUESTS_PATH}/me`;
const PASSWORD_PATH = `${ME_PATH}/password`;
// often enough to spot going on air without sitting on refresh
const STATUS_POLL_INTERVAL_MS = 10000;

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
        <Link href={GUEST_GUIDE_PATH} className="transition-colors hover:text-den-accent-soft">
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
 * logging in with their handle and password, in the den's look, with the way in for
 * anyone who isn't a guest dj yet.
 *
 * @param {object} props
 * @param {(username: string, password: string) => Promise<string | null>} props.login - logs in; resolves to an error, or null.
 * @returns {JSX.Element} the login.
 */
function GuestLogin({ login }: { login: (username: string, password: string) => Promise<string | null> }) {
  const [handle, setHandle] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(await login(handle.trim(), password));
    setBusy(false);
  };

  return (
    <div className="max-w-md">
      <p className="mt-6 text-den-muted">
        Where guest djs get their stream set up, see when they&apos;re on air, and look after their page and sets.
      </p>
      <form onSubmit={submit} className="mt-8 flex flex-col gap-5">
        <DenField label="Handle" htmlFor="booth-handle">
          <input
            id="booth-handle"
            className={`${DEN_INPUT_CLASS} font-den-mono`}
            value={handle}
            onChange={(event) => setHandle(event.target.value)}
            autoCapitalize="none"
            autoComplete="username"
            required
          />
        </DenField>
        <DenField label="Password" htmlFor="booth-password">
          <input
            id="booth-password"
            type="password"
            className={DEN_INPUT_CLASS}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
          />
        </DenField>
        <DenButton disabled={busy} className="self-start">
          {busy ? "Logging in..." : "Log in"}
        </DenButton>
        {error && <p className="text-sm text-den-accent-soft">{error}</p>}
      </form>
      <p className="mt-10 border-t border-den-line pt-4 text-sm text-den-muted">
        Not a guest dj yet?{" "}
        <Link href={GUEST_JOIN_PATH} className="border-b border-den-accent text-den-ink transition-colors hover:text-den-accent-soft">
          Ask to join
        </Link>
        .
      </p>
    </div>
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
      <Card className="mb-4 border-orange-500/50 p-3 text-sm">
        <p className="font-semibold text-orange-400">You&apos;re on air.</p>
        <p className="mt-1 text-slate-400">
          It&apos;s recording, and people can listen in the{" "}
          <Link href={LIVE_ROOM_PATH} className="text-slate-200 underline">
            live room
          </Link>
          . Give it a cover and send an alert below.
        </p>
      </Card>
    );
  }

  if (status.live) {
    const who = status.dj?.name ?? "Tyler";
    return (
      <Card className="mb-4 p-3 text-sm">
        <p className="font-semibold text-slate-100">{who}&apos;s on air right now.</p>
        <p className="mt-1 text-slate-400">
          One dj at a time. butt can&apos;t connect until they stop, and it keeps trying, so you go on as soon as they&apos;re done.
        </p>
      </Card>
    );
  }

  return (
    <Card className="mb-4 p-3 text-sm">
      <p className="font-semibold text-slate-100">Off air.</p>
      <p className="mt-1 text-slate-400">Play something and butt goes live on its own; this page shows it within a few seconds.</p>
    </Card>
  );
}

/**
 * changing their login password: the current one, then the new one twice. a forgotten
 * one gets reset by tyler from the admin page instead.
 *
 * @returns {JSX.Element} the card.
 */
function PasswordCard() {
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
        <summary className="cursor-pointer text-sm font-semibold text-slate-100">Change your login password</summary>
        <form onSubmit={save} className="mt-3 flex flex-col gap-3">
          <Field label="Current password" htmlFor="guest-current-password">
            <input
              id="guest-current-password"
              type="password"
              autoComplete="current-password"
              className={INPUT_CLASS}
              value={current}
              onChange={(event) => setCurrent(event.target.value)}
            />
          </Field>
          <Field label="New password" htmlFor="guest-new-password">
            <input
              id="guest-new-password"
              type="password"
              autoComplete="new-password"
              className={INPUT_CLASS}
              value={next}
              onChange={(event) => setNext(event.target.value)}
            />
          </Field>
          <Field label="New password again" htmlFor="guest-new-password-again">
            <input
              id="guest-new-password-again"
              type="password"
              autoComplete="new-password"
              className={INPUT_CLASS}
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
        <p className="mt-2 text-xs text-slate-500">Forgot it? Ask Tyler, he can reset it.</p>
        <FlashMessage flash={flash} />
      </details>
    </Card>
  );
}

/**
 * everything once they're logged in: the den's header with their name, then the console
 * (the admin page's dark cards): on air or not, their stream setup, the live set's cover
 * and alert, their page, their password, and their sets.
 *
 * @param {object} props
 * @param {() => void} props.onLogout - logs out.
 * @returns {JSX.Element} the booth.
 */
function Booth({ onLogout }: { onLogout: () => void }) {
  const profile = useAdminData<DjGuestMe>(ME_PATH, "couldn't load your profile");
  const sets = useDjSets();
  const { data: status } = usePoll(fetchDjStatus, STATUS_POLL_INTERVAL_MS);
  const me = profile.data;
  const onAir = Boolean(me && status?.live && status.dj?.id === me.id);
  const replaceMe = (updated: DjGuestMe) => profile.setData(() => updated);

  return (
    <>
      <BoothHeader>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 font-den-mono text-[11px] uppercase">
          {me && (
            <Link href={djProfilePath(me.handle)} className="border-b border-den-accent transition-colors hover:text-den-accent-soft">
              {me.name}&apos;s page &rarr;
            </Link>
          )}
          <button type="button" onClick={onLogout} className="text-den-muted transition-colors hover:text-den-accent-soft">
            Log out
          </button>
        </div>
      </BoothHeader>

      <div className="mt-8 rounded-2xl bg-slate-950 p-3 text-slate-100 sm:p-5">
        {!me && <Muted>{profile.error ?? "Loading your profile..."}</Muted>}
        {me && (
          <>
            <StatusCard status={status} me={me} />
            <GuestStreamCard me={me} onChange={replaceMe} />
            <OnAirCard guestId={me.id} />
            <GuestAlertsPanel name={me.name} onAir={onAir} onLabelledSet={sets.reload} />
            <GuestProfileCard me={me} onChange={replaceMe} />
            <PasswordCard />
            <h2 className="mb-2 text-sm font-semibold text-slate-100">Your sets</h2>
            <DjSetList sets={sets} guestId={me.id} />
          </>
        )}
      </div>
    </>
  );
}

/**
 * the guest dj booth (/opium-den/live/guest): the login, then their booth. guest djs ask
 * to join at /opium-den/live/guest/join and tyler approves them from the admin page's DJ
 * tab. the on air card, alerts and set list are the admin page's DJ tab pieces, which
 * send this page's login instead of the admin's. see website/docs/OPIUM_DEN.md and
 * pi/docs/services/dj-stream.md#guest-djs.
 *
 * @returns {JSX.Element} the booth page.
 */
export default function GuestBooth() {
  const { token, ready, login, logout } = useAdminAuth(GUEST_TOKEN_STORAGE_KEY, GUEST_LOGIN_PATH);
  const adminFetch = useMemo(() => (token ? createAdminFetch(token, logout) : null), [token, logout]);

  return (
    <main className="mx-auto w-full max-w-5xl px-4 pb-16 pt-24 sm:px-8 sm:pt-28">
      {ready && !adminFetch && (
        <BoothHeader>
          <GuestLogin login={login} />
        </BoothHeader>
      )}
      {adminFetch && (
        <AdminFetchContext.Provider value={adminFetch}>
          <Booth onLogout={logout} />
        </AdminFetchContext.Provider>
      )}
    </main>
  );
}
