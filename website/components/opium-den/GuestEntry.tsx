"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  BOOTH_JOIN_PARAM,
  BOOTH_JOIN_PATH,
  BOOTH_PATH,
  BOOTH_RESET_PARAM,
  DJ_GUEST_LOGIN_PATH,
} from "@/app/opium-den/djApi";
import { HTTP_UNAUTHORIZED } from "@/lib/http";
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
import { ResetLinkRequest, ResetPasswordPanel } from "./GuestPasswordReset";

/** which tab is picked. */
type EntryTab = "login" | "join";

const ENTRY_TABS: DenTab<EntryTab>[] = [
  { id: "login", label: "Log in" },
  { id: "join", label: "Make an account" },
];
const TABS_ID = "booth-entry";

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
 * logging in with their handle and password. a wrong one offers making an account with
 * that handle (most likely they're new).
 * "forgot your password?" opens asking for a reset link under it (ResetLinkRequest).
 *
 * @param {object} props
 * @param {(token: string) => void} props.onToken - keeps the token, opening their booth.
 * @param {(handle: string) => void} props.onMakeAccount - switches to making an account, with this handle.
 * @returns {JSX.Element} the login.
 */
function LoginForm({
  onToken,
  onMakeAccount,
}: {
  onToken: (token: string) => void;
  onMakeAccount: (handle: string) => void;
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
                  onClick={() => onMakeAccount(normalized)}
                  className={DEN_LINK_CLASS}
                >
                  Make an account{normalized ? ` as ${normalized}` : ""}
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
 * the one way in for djs, before they're logged in: log in, or make an account, which
 * logs them straight in. the picked tab is in the url (`?join`), so a refresh or the back
 * button keeps it and it can be linked straight to. a reset email's link (`?reset=`) opens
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

  const pickTab = (next: EntryTab) =>
    router.replace(next === "join" ? BOOTH_JOIN_PATH : BOOTH_PATH, { scroll: false });
  const makeAccount = (asHandle: string) => {
    setHandle(asHandle);
    pickTab("join");
  };

  // a spent reset token or ?join comes off the url before they're in
  const enterBooth = (newToken: string) => {
    router.replace(BOOTH_PATH, { scroll: false });
    onToken(newToken);
  };

  return (
    <div className="mt-6 max-w-xl">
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
            onToken={enterBooth}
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
            label="Log in or make an account"
            className="mt-8"
          />
          <div {...tabPanelProps(TABS_ID, tab)} className="pt-8 focus:outline-none">
            {tab === "login" && <LoginForm onToken={onToken} onMakeAccount={makeAccount} />}
            {tab === "join" && (
              <GuestJoinForm
                key={handle}
                initialHandle={handle}
                onToken={enterBooth}
                onShowLogin={() => pickTab("login")}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}
