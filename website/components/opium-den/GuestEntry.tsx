"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  DJ_GUEST_LOGIN_PATH,
  DJ_GUEST_LOGIN_STATE_WAITING,
  BOOTH_GUIDE_PATH,
  BOOTH_JOIN_PARAM,
} from "@/app/opium-den/djApi";
import { requestLoginToken } from "@/lib/useAdminAuth";
import { DEN_INPUT_CLASS, DenButton, DenField } from "./DenForm";
import GuestJoinForm from "./GuestJoinForm";
import GuestOnboardingTrack from "./GuestOnboardingTrack";

/** which part of the way in is showing. */
type EntryMode = "login" | "join" | "waiting";

const UNAUTHORIZED_STATUS = 401;
const FORBIDDEN_STATUS = 403;
// onboarding track stages (see GuestOnboardingTrack): asking, then waiting on tyler
const ASKING_STAGE = 0;
const WAITING_STAGE = 1;
const LINK_CLASS =
  "border-b border-den-accent text-den-ink transition-colors hover:text-den-accent-soft";

/**
 * whether a refused login's detail says their request's still waiting on tyler.
 *
 * @param {unknown} detail - the 403's detail.
 * @returns {boolean} true while it's waiting.
 */
function isWaiting(detail: unknown): boolean {
  return Boolean(
    detail &&
    typeof detail === "object" &&
    "state" in detail &&
    detail.state === DJ_GUEST_LOGIN_STATE_WAITING
  );
}

/**
 * the two tabs at the top: log in, or ask to join.
 *
 * @param {object} props
 * @param {EntryMode} props.mode - what's showing.
 * @param {(mode: EntryMode) => void} props.onChange - switches.
 * @returns {JSX.Element} the tabs.
 */
function EntryTabs({ mode, onChange }: { mode: EntryMode; onChange: (mode: EntryMode) => void }) {
  const tab = (target: EntryMode, label: string) => {
    const active = mode === target || (target === "join" && mode === "waiting");
    return (
      <button
        type="button"
        onClick={() => onChange(target)}
        aria-pressed={active}
        className={`border-b-2 pb-1.5 transition-colors ${
          active
            ? "border-den-accent text-den-ink"
            : "border-transparent text-den-muted hover:text-den-accent-soft"
        }`}
      >
        {label}
      </button>
    );
  };
  return (
    <div className="mt-8 flex gap-6 border-b border-den-line font-den-mono text-[11px] uppercase">
      {tab("login", "Log in")}
      {tab("join", "Ask to join")}
    </div>
  );
}

/**
 * logging in with their handle and password. a wrong one offers asking to join with that
 * handle (most likely they're new); a request that's still waiting goes to where it stands.
 *
 * @param {object} props
 * @param {(token: string) => void} props.onToken - keeps the token, opening their booth.
 * @param {(handle: string) => void} props.onWaiting - their request's still waiting.
 * @param {(handle: string) => void} props.onAskToJoin - switches to asking, with this handle.
 * @returns {JSX.Element} the login.
 */
function LoginForm({
  onToken,
  onWaiting,
  onAskToJoin,
}: {
  onToken: (token: string) => void;
  onWaiting: (handle: string) => void;
  onAskToJoin: (handle: string) => void;
}) {
  const [handle, setHandle] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [unknown, setUnknown] = useState(false);
  const [busy, setBusy] = useState(false);
  const trimmed = handle.trim().toLowerCase();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setUnknown(false);
    const result = await requestLoginToken(DJ_GUEST_LOGIN_PATH, trimmed, password);
    setBusy(false);
    if ("token" in result) {
      onToken(result.token);
      return;
    }
    if (result.status === FORBIDDEN_STATUS && isWaiting(result.detail)) {
      onWaiting(trimmed);
      return;
    }
    setError(result.error);
    setUnknown(result.status === UNAUTHORIZED_STATUS);
  };

  return (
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
      {unknown && (
        <p className="text-sm text-den-muted">
          New here?{" "}
          <button type="button" onClick={() => onAskToJoin(trimmed)} className={LINK_CLASS}>
            Ask to join{trimmed ? ` as ${trimmed}` : ""}
          </button>
          .
        </p>
      )}
    </form>
  );
}

/**
 * where a waiting request stands, for someone who's asked and tried to log in.
 *
 * @param {object} props
 * @param {string} props.handle - their handle.
 * @returns {JSX.Element} the note.
 */
function WaitingNote({ handle }: { handle: string }) {
  return (
    <div role="status" className="mt-8 border border-den-ink bg-den-raised p-5">
      <p className="text-lg font-semibold">You&apos;ve asked, and it&apos;s with Tyler.</p>
      <p className="mt-2 text-den-muted">
        Your request as <span className="font-den-mono text-den-ink">{handle}</span> is waiting for
        him to let you in. You&apos;ll get an email when he does; then log in here with the same
        handle and password. Meanwhile the{" "}
        <Link href={BOOTH_GUIDE_PATH} className={LINK_CLASS}>
          setup guide
        </Link>{" "}
        shows what comes next, and getting your sound into butt doesn&apos;t have to wait.
      </p>
    </div>
  );
}

/**
 * the one way in for guest djs, before they're logged in: log in, or ask to join (with
 * `?join` it opens there), or, for a request that's still waiting, where it stands. the
 * onboarding track shows where they are on the way from asking to a first set. needs a
 * Suspense boundary above it, for the query.
 *
 * @param {object} props
 * @param {(token: string) => void} props.onToken - keeps the login's token, opening their booth.
 * @returns {JSX.Element} the way in.
 */
export default function GuestEntry({ onToken }: { onToken: (token: string) => void }) {
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<EntryMode>(
    searchParams.has(BOOTH_JOIN_PARAM) ? "join" : "login"
  );
  const [handle, setHandle] = useState("");
  const [sent, setSent] = useState(false);

  const askToJoin = (asHandle: string) => {
    setHandle(asHandle);
    setMode("join");
  };
  const showWaiting = (asHandle: string) => {
    setHandle(asHandle);
    setMode("waiting");
  };

  return (
    <div className="max-w-3xl">
      <p className="mt-6 max-w-xl text-den-muted">
        Stream live into the den&apos;s room from your own decks, wherever you are. Every set gets
        recorded and lands on your own page, with its chat. Already a guest DJ? Log in. New? Ask to
        join, and Tyler will let you in.
      </p>
      <EntryTabs mode={mode} onChange={setMode} />
      {mode === "login" && (
        <div className="max-w-md">
          <LoginForm onToken={onToken} onWaiting={showWaiting} onAskToJoin={askToJoin} />
        </div>
      )}
      {mode === "waiting" && (
        <>
          <GuestOnboardingTrack current={WAITING_STAGE} />
          <WaitingNote handle={handle} />
        </>
      )}
      {mode === "join" && (
        <>
          <GuestOnboardingTrack current={sent ? WAITING_STAGE : ASKING_STAGE} />
          <div className="max-w-xl">
            <GuestJoinForm
              key={handle}
              initialHandle={handle}
              onSent={() => setSent(true)}
              onShowLogin={() => setMode("login")}
            />
          </div>
        </>
      )}
      {mode === "login" && (
        <div className="mt-14">
          <h2 className="font-den-mono text-[11px] uppercase text-den-muted">How it works</h2>
          <GuestOnboardingTrack />
        </div>
      )}
    </div>
  );
}
