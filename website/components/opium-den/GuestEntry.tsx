"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  BOOTH_GUIDE_PATH,
  BOOTH_JOIN_PARAM,
  BOOTH_JOIN_PATH,
  BOOTH_PATH,
  BOOTH_RESET_PARAM,
  DJ_GUEST_LOGIN_PATH,
  DJ_GUEST_LOGIN_STATE_WAITING,
} from "@/app/opium-den/djApi";
import { HTTP_FORBIDDEN, HTTP_UNAUTHORIZED } from "@/lib/http";
import { requestLoginToken } from "@/lib/useAdminAuth";
import {
  DEN_INPUT_CLASS,
  DEN_LINK_CLASS,
  DenButton,
  DenField,
  DenTabs,
  PasswordInput,
  tabPanelProps,
  type DenTab,
} from "./DenForm";
import GuestJoinForm from "./GuestJoinForm";
import GuestOnboardingTrack from "./GuestOnboardingTrack";
import { ResetLinkRequest, ResetPasswordPanel } from "./GuestPasswordReset";

/** which tab is picked. */
type EntryTab = "login" | "join";

const ENTRY_TABS: DenTab<EntryTab>[] = [
  { id: "login", label: "Log in" },
  { id: "join", label: "Ask to join" },
];
const TABS_ID = "booth-entry";
// onboarding track stages (see GuestOnboardingTrack): asking, then waiting on tyler
const ASKING_STAGE = 0;
const WAITING_STAGE = 1;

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
 * a handle as typed, the way the backend matches it: no @ in front, no spaces, lowercase.
 *
 * @param {string} typed - what's in the box.
 * @returns {string} the handle.
 */
function normalizeHandle(typed: string): string {
  return typed.trim().replace(/^@/, "").toLowerCase();
}

/**
 * logging in with their handle and password. a wrong one offers asking to join with that
 * handle (most likely they're new); a request that's still waiting goes to where it stands.
 * "forgot your password?" opens asking for a reset link under it (ResetLinkRequest).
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
  const [forgot, setForgot] = useState(false);
  const normalized = normalizeHandle(handle);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setUnknown(false);
    const result = await requestLoginToken(DJ_GUEST_LOGIN_PATH, normalized, password);
    setBusy(false);
    if ("token" in result) {
      onToken(result.token);
      return;
    }
    if (result.status === HTTP_FORBIDDEN && isWaiting(result.detail)) {
      onWaiting(normalized);
      return;
    }
    setError(result.error);
    setUnknown(result.status === HTTP_UNAUTHORIZED);
  };

  return (
    <>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <DenField label="Handle" htmlFor="booth-handle">
          <input
            id="booth-handle"
            className={`${DEN_INPUT_CLASS} font-den-mono`}
            value={handle}
            onChange={(event) => setHandle(event.target.value)}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoComplete="username"
            required
          />
        </DenField>
        <DenField label="Password" htmlFor="booth-password">
          <PasswordInput
            id="booth-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
          />
          <button
            type="button"
            onClick={() => setForgot(!forgot)}
            aria-expanded={forgot}
            className="mt-1.5 font-den-mono text-[11px] uppercase text-den-muted transition-colors hover:text-den-accent-soft"
          >
            Forgot your password?
          </button>
        </DenField>
        {error && (
          <div role="alert" className="border border-den-accent bg-den-bg p-3 text-sm">
            <p className="text-den-accent-soft">{error}</p>
            {unknown && (
              <p className="mt-1 text-den-muted">
                New here?{" "}
                <button
                  type="button"
                  onClick={() => onAskToJoin(normalized)}
                  className={DEN_LINK_CLASS}
                >
                  Ask to join{normalized ? ` as ${normalized}` : ""}
                </button>
              </p>
            )}
          </div>
        )}
        <DenButton disabled={busy} className="self-start">
          {busy ? "Logging in..." : "Log in"}
        </DenButton>
      </form>
      {forgot && (
        <div className="mt-8">
          <ResetLinkRequest initialLogin={handle.trim()} onClose={() => setForgot(false)} />
        </div>
      )}
    </>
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
    <div role="status" className="border border-den-ink bg-den-raised p-5">
      <p className="text-lg font-semibold">You&apos;ve asked, and it&apos;s with Tyler.</p>
      <p className="mt-2 text-den-muted">
        Your request as <span className="font-den-mono text-den-ink">{handle}</span> is waiting for
        him to let you in. You&apos;ll get an email when he does; then log in here with the same
        handle and password. Meanwhile the{" "}
        <Link href={BOOTH_GUIDE_PATH} className={DEN_LINK_CLASS}>
          setup guide
        </Link>{" "}
        shows what comes next, and getting your sound into butt doesn&apos;t have to wait.
      </p>
    </div>
  );
}

/**
 * the one way in for djs, before they're logged in: log in, or ask to join, or, for a
 * request that's still waiting, where it stands. the picked tab is in the url (`?join`),
 * so a refresh or the back button keeps it and it can be linked straight to. the form
 * comes first; the onboarding track sits beside it (under it on phones), showing where
 * they are on the way from asking to a first set. a reset email's link (`?reset=`) opens
 * setting a new password instead. needs a Suspense boundary above it, for the query.
 *
 * @param {object} props
 * @param {(token: string) => void} props.onToken - keeps the login's token, opening their booth.
 * @param {string | null} [props.notice] - why they're seeing this, like an expired login.
 * @returns {JSX.Element} the way in.
 */
export default function GuestEntry({
  onToken,
  notice,
}: {
  onToken: (token: string) => void;
  notice?: string | null;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab: EntryTab = searchParams.has(BOOTH_JOIN_PARAM) ? "join" : "login";
  const resetToken = searchParams.get(BOOTH_RESET_PARAM);
  const [handle, setHandle] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [sent, setSent] = useState(false);

  const pickTab = (next: EntryTab) => {
    setWaiting(false);
    setSent(false);
    router.replace(next === "join" ? BOOTH_JOIN_PATH : BOOTH_PATH, { scroll: false });
  };
  const askToJoin = (asHandle: string) => {
    setHandle(asHandle);
    pickTab("join");
  };
  const showWaiting = (asHandle: string) => {
    setHandle(asHandle);
    setWaiting(true);
  };

  // the token's spent either way, so it comes off the url before they're in
  const finishReset = (newToken: string) => {
    router.replace(BOOTH_PATH, { scroll: false });
    onToken(newToken);
  };

  const stage = waiting || sent ? WAITING_STAGE : tab === "join" ? ASKING_STAGE : undefined;

  return (
    <div className="mt-6 grid gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="max-w-xl">
        <p className="text-den-muted">
          Stream live into the den&apos;s room from your own decks, wherever you are. Every set gets
          recorded and lands on your own page, with its chat.
        </p>
        {notice && (
          <p
            role="status"
            className="mt-5 border border-den-accent bg-den-bg p-3 text-sm text-den-accent-soft"
          >
            {notice}
          </p>
        )}
        {resetToken !== null && (
          <div className="mt-8">
            <ResetPasswordPanel
              token={resetToken}
              onToken={finishReset}
              onCancel={() => pickTab("login")}
            />
          </div>
        )}
        {resetToken === null && (
          <>
            <DenTabs
              tabs={ENTRY_TABS}
              value={tab}
              onChange={pickTab}
              idPrefix={TABS_ID}
              label="Log in or ask to join"
              className="mt-8"
            />
            <div {...tabPanelProps(TABS_ID, tab)} className="pt-8 focus:outline-none">
              {waiting && <WaitingNote handle={handle} />}
              {!waiting && tab === "login" && (
                <LoginForm onToken={onToken} onWaiting={showWaiting} onAskToJoin={askToJoin} />
              )}
              {!waiting && tab === "join" && (
                <GuestJoinForm
                  key={handle}
                  initialHandle={handle}
                  onSent={() => setSent(true)}
                  onShowLogin={() => pickTab("login")}
                />
              )}
            </div>
          </>
        )}
      </div>
      <aside>
        <h2 className="font-den-mono text-[11px] uppercase text-den-muted">How it works</h2>
        <GuestOnboardingTrack current={stage} vertical className="mt-3" />
      </aside>
    </div>
  );
}
